from flask import Flask, jsonify, request
from flask_cors import CORS
from db import get_database
from bson import ObjectId
import datetime
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})  # ← only once, with wildcard
app.config['SECRET_KEY'] = 'yayaya'

db = get_database()


# ===== Test Connection =====
@app.route('/test-connection', methods=['GET'])
def test_connection():
    try:
        db.command('ping')
        return jsonify({"status": "Online", "message": "Connected to MongoDB successfully!"}), 200
    except Exception as e:
        return jsonify({"status": "Offline", "error": str(e)}), 500


# ===== Auth: Signup =====
@app.route('/api/auth/signup', methods=['POST'])
def signup():
    try:
        data     = request.json
        name     = data.get('name', '').strip()
        email    = data.get('email', '').strip().lower()
        password = data.get('password', '')
        role     = data.get('role', 'user')

        if not name or not email or not password:
            return jsonify({"message": "All fields are required"}), 400
        if len(password) < 6:
            return jsonify({"message": "Password must be at least 6 characters"}), 400

        users = db['users']
        if users.find_one({'email': email}):
            return jsonify({"message": "An account with this email already exists"}), 409

        hashed = generate_password_hash(password)
        result = users.insert_one({
            'name':       name,
            'email':      email,
            'password':   hashed,
            'role':       role,
            'created_at': datetime.datetime.utcnow()
        })

        print(f"✅ New user: {email} ({role})")
        return jsonify({
            "message": "Account created successfully",
            "user_id": str(result.inserted_id),
            "name":    name,
            "email":   email,
            "role":    role
        }), 201

    except Exception as e:
        print("❌ Signup error:", str(e))
        return jsonify({"message": str(e)}), 500


# ===== Auth: Login =====
@app.route('/api/auth/login', methods=['POST'])
def login():
    try:
        data     = request.json
        email    = data.get('email', '').strip().lower()
        password = data.get('password', '')
        role     = data.get('role', 'user')

        if not email or not password:
            return jsonify({"message": "Email and password are required"}), 400

        users = db['users']
        user  = users.find_one({'email': email, 'role': role})

        if not user:
            return jsonify({"message": "No account found with this email and role"}), 404

        if not check_password_hash(user['password'], password):
            return jsonify({"message": "Incorrect password"}), 401

        print(f"✅ Login: {email} ({role})")
        return jsonify({
            "message": "Login successful",
            "user_id": str(user['_id']),
            "name":    user.get('name'),
            "email":   user.get('email'),
            "role":    user.get('role')
        }), 200

    except Exception as e:
        print("❌ Login error:", str(e))
        return jsonify({"message": str(e)}), 500


# ===== Create Booking =====
@app.route('/api/bookings', methods=['POST'])
def create_booking():
    try:
        data   = request.json
        car_id = data.get('car_id')
        if not car_id:
            return jsonify({"message": "car_id is required"}), 400

        cars_collection     = db['cars']
        bookings_collection = db['bookings']

        car = cars_collection.find_one({'_id': ObjectId(car_id), 'status': 'available'})
        if not car:
            return jsonify({"message": "Car is not available or does not exist"}), 404

        result = bookings_collection.insert_one({
            'car_id':            car_id,
            'car_make':          car.get('make'),
            'car_model':         car.get('model'),
            'car_license_plate': car.get('license_plate'),
            'car_image':         car.get('image'),
            'pickup_location':   data.get('pickup_location'),
            'dropoff_location':  data.get('dropoff_location'),
            'trip_type':         data.get('trip_type'),
            'members':           data.get('members'),
            'pickup_date':       data.get('pickup_date'),
            'pickup_time':       data.get('pickup_time'),
            'price_per_day':     car.get('price_per_day'),
            'user_id':           data.get('user_id'),
            'status':            'confirmed',
            'created_at':        datetime.datetime.utcnow()
        })

        cars_collection.update_one(
            {'_id': ObjectId(car_id)},
            {'$set': {'status': 'booked'}}
        )

        print(f"✅ Booking saved: {str(result.inserted_id)}")
        return jsonify({
            "message":    "Booking created successfully",
            "booking_id": str(result.inserted_id),
            "car":        f"{car.get('make')} {car.get('model')}"
        }), 201

    except Exception as e:
        print("❌ Booking error:", str(e))
        return jsonify({"message": str(e)}), 500


# ===== Get Bookings =====
@app.route('/api/bookings', methods=['GET'])
def get_bookings():
    try:
        user_id  = request.args.get('user_id')
        query    = {'user_id': user_id} if user_id else {}
        bookings = list(db['bookings'].find(query).sort('created_at', -1))
        for b in bookings:
            b['_id'] = str(b['_id'])
        return jsonify(bookings), 200
    except Exception as e:
        return jsonify({"message": str(e)}), 500


# ===== Cancel Booking =====
@app.route('/api/bookings/cancel', methods=['POST'])
def cancel_booking():
    try:
        data       = request.json
        booking_id = data.get('booking_id')
        user_id    = data.get('user_id')

        if not booking_id:
            return jsonify({"message": "booking_id is required"}), 400

        bookings = db['bookings']
        cars     = db['cars']

        # Find the booking
        booking = bookings.find_one({'_id': ObjectId(booking_id)})
        if not booking:
            return jsonify({"message": "Booking not found"}), 404

        # Make sure the user owns this booking
        if booking.get('user_id') != user_id:
            return jsonify({"message": "Unauthorized"}), 403

        # Already cancelled?
        if booking.get('status') == 'cancelled':
            return jsonify({"message": "Booking already cancelled"}), 400

        # 1. Mark booking as cancelled
        bookings.update_one(
            {'_id': ObjectId(booking_id)},
            {'$set': {'status': 'cancelled'}}
        )

        # 2. Set the car back to available
        car_id = booking.get('car_id')
        if car_id:
            cars.update_one(
                {'_id': ObjectId(car_id)},
                {'$set': {'status': 'available'}}
            )

        print(f"✅ Booking {booking_id} cancelled — car {car_id} set back to available")
        return jsonify({"message": "Booking cancelled successfully"}), 200

    except Exception as e:
        print("❌ Cancel error:", str(e))
        return jsonify({"message": str(e)}), 500


# ===== Car Search =====
@app.route('/api/cars/search', methods=['POST'])
def search_cars():
    try:
        pickup   = request.json.get('pickup_location', '').strip().lower()
        all_cars = list(db['cars'].find({'status': 'available'}))

        matching = []
        for car in all_cars:
            loc   = car.get('location', '').lower()
            areas = [a.strip().lower() for a in car.get('pickup_areas', [])]
            if pickup in loc or any(pickup in a or a in pickup for a in areas):
                car['_id'] = str(car['_id'])
                matching.append(car)

        if not matching:
            for car in all_cars:
                car['_id'] = str(car['_id'])
            matching = all_cars

        return jsonify(matching), 200
    except Exception as e:
        return jsonify({"message": str(e)}), 500


# ===== Get All Cars =====
@app.route('/api/cars', methods=['GET'])
def get_all_cars():
    try:
        cars = list(db['cars'].find({'status': 'available'}))
        for car in cars:
            car['_id'] = str(car['_id'])
        return jsonify(cars), 200
    except Exception as e:
        return jsonify({"message": str(e)}), 500


# ===== Clear Cars =====
@app.route('/api/cars/clear', methods=['DELETE'])
def clear_cars():
    try:
        result = db['cars'].delete_many({})
        return jsonify({"message": f"Deleted {result.deleted_count} cars"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ===== Add Car =====
@app.route('/api/cars/add', methods=['POST'])
def add_car():
    try:
        data   = request.json
        result = db['cars'].insert_one({
            'make':          data.get('make'),
            'model':         data.get('model'),
            'year':          data.get('year'),
            'license_plate': data.get('license_plate'),
            'type':          data.get('type'),
            'capacity':      data.get('capacity'),
            'price_per_day': data.get('price_per_day'),
            'location':      data.get('location'),
            'pickup_areas':  data.get('pickup_areas', []),
            'fuel_type':     data.get('fuel_type'),
            'transmission':  data.get('transmission'),
            'owner_name':    data.get('owner_name'),
            'phone':         data.get('phone'),
            'image':         data.get('image'),
            'status':        'available',
            'added_at':      datetime.datetime.utcnow()
        })
        return jsonify({"message": "Car added successfully", "car_id": str(result.inserted_id)}), 201
    except Exception as e:
        return jsonify({"message": str(e)}), 500


# ===== Update Car Image =====
@app.route('/api/cars/update-image', methods=['POST'])
def update_car_image():
    try:
        data = request.json
        db['cars'].update_one(
            {'_id': ObjectId(data['car_id'])},
            {'$set': {'image': data['image']}}
        )
        return jsonify({"message": "Image updated"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True, port=5000)