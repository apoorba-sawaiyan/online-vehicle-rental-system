# routes/booking_routes.py
from flask import Blueprint, request, jsonify
from datetime import datetime, timedelta
from pymongo import MongoClient, ASCENDING, DESCENDING
from bson import ObjectId
import uuid

# Create Blueprint
booking_bp = Blueprint('booking', __name__)

# MongoDB Connection
client = MongoClient('mongodb://localhost:27017/')
db = client['car_rental_db']
cars_collection = db['cars']
bookings_collection = db['bookings']

# Booking status constants
BOOKING_STATUS = {
    'PENDING': 'pending',
    'CONFIRMED': 'confirmed',
    'ACTIVE': 'active',
    'COMPLETED': 'completed',
    'CANCELLED': 'cancelled',
    'NO_SHOW': 'no_show'
}

# Create indexes
def init_indexes():
    try:
        cars_collection.create_index([("id", ASCENDING)])
        cars_collection.create_index([("status", ASCENDING)])
        bookings_collection.create_index([("booking_id", ASCENDING)], unique=True)
        bookings_collection.create_index([("user_id", ASCENDING)])
        bookings_collection.create_index([("car_id", ASCENDING)])
        bookings_collection.create_index([("status", ASCENDING)])
        print("✓ Database indexes created successfully")
    except Exception as e:
        print(f"⚠ Error creating indexes: {e}")

init_indexes()

def generate_booking_id():
    return f"BOOK{uuid.uuid4().hex[:8].upper()}"

def is_car_available(car_id, start_date, end_date, exclude_booking_id=None):
    """Check if car is available for given date range"""
    car = cars_collection.find_one({"id": car_id})
    
    if not car:
        return False, "Car not found"
    
    if car.get('status') == 'maintenance':
        return False, "Car is under maintenance"
    
    if isinstance(start_date, str):
        start_date = datetime.fromisoformat(start_date)
    if isinstance(end_date, str):
        end_date = datetime.fromisoformat(end_date)
    
    # Check for overlapping bookings
    for booking in car.get('bookings', []):
        if exclude_booking_id and booking.get('booking_id') == exclude_booking_id:
            continue
            
        if booking.get('status') in [BOOKING_STATUS['CONFIRMED'], BOOKING_STATUS['ACTIVE']]:
            booking_start = booking['start_date']
            booking_end = booking['end_date']
            
            if isinstance(booking_start, str):
                booking_start = datetime.fromisoformat(booking_start)
            if isinstance(booking_end, str):
                booking_end = datetime.fromisoformat(booking_end)
            
            if start_date < booking_end and end_date > booking_start:
                return False, f"Car is already booked from {booking_start.strftime('%Y-%m-%d %H:%M')} to {booking_end.strftime('%Y-%m-%d %H:%M')}"
    
    return True, "Car is available"

def calculate_total_cost(price_per_day, start_date, end_date):
    if isinstance(start_date, str):
        start_date = datetime.fromisoformat(start_date)
    if isinstance(end_date, str):
        end_date = datetime.fromisoformat(end_date)
    
    duration = end_date - start_date
    days = duration.days + (1 if duration.seconds > 0 else 0)
    days = max(1, days)
    
    return days * float(price_per_day)

def update_car_availability(car_id):
    """Update car status based on current bookings"""
    car = cars_collection.find_one({"id": car_id})
    if not car:
        return
    
    current_time = datetime.now()
    has_active_booking = False
    
    for booking in car.get('bookings', []):
        if booking.get('status') in [BOOKING_STATUS['CONFIRMED'], BOOKING_STATUS['ACTIVE']]:
            booking_start = booking['start_date']
            booking_end = booking['end_date']
            
            if isinstance(booking_start, str):
                booking_start = datetime.fromisoformat(booking_start)
            if isinstance(booking_end, str):
                booking_end = datetime.fromisoformat(booking_end)
            
            if booking_start <= current_time <= booking_end:
                has_active_booking = True
                break
    
    new_status = "booked" if has_active_booking else "available"
    
    if car.get('status') != 'maintenance':
        cars_collection.update_one(
            {"id": car_id},
            {"$set": {"status": new_status, "updated_at": datetime.utcnow()}}
        )

@booking_bp.route('/api/bookings', methods=['POST'])
def create_booking():
    try:
        data = request.json
        print("📥 New booking request:", data)
        
        # Support both 'car_id' and 'carID' field names
        car_id = data.get('car_id') or data.get('carID')
        user_id = data.get('user_id', 'anonymous')
        start_date = data.get('start_date')
        end_date = data.get('end_date')
        pickup_location = data.get('pickup_location', '')
        
        if not car_id:
            return jsonify({"success": False, "error": "car_id is required"}), 400
        if not start_date or not end_date:
            return jsonify({"success": False, "error": "start_date and end_date are required"}), 400
        
        try:
            start_date = datetime.fromisoformat(start_date)
            end_date = datetime.fromisoformat(end_date)
        except ValueError:
            return jsonify({"success": False, "error": "Invalid date format. Use ISO format (YYYY-MM-DDTHH:MM:SS)"}), 400
        
        if start_date >= end_date:
            return jsonify({"success": False, "error": "End date must be after start date"}), 400
        
        if start_date < datetime.now():
            return jsonify({"success": False, "error": "Cannot book for past dates"}), 400
        
        # Check car availability
        available, message = is_car_available(car_id, start_date, end_date)
        if not available:
            return jsonify({"success": False, "error": message}), 409
        
        # Get car details
        car = cars_collection.find_one({"id": car_id})
        if not car:
            return jsonify({"success": False, "error": "Car not found"}), 404
        
        # Calculate cost
        price_per_day = float(car.get('price_per_day', 1000))
        total_cost = calculate_total_cost(price_per_day, start_date, end_date)
        
        # Generate booking ID
        booking_id = generate_booking_id()
        
        # Create booking document
        booking = {
            "booking_id": booking_id,
            "car_id": car_id,
            "user_id": user_id,
            "start_date": start_date,
            "end_date": end_date,
            "pickup_location": pickup_location,
            "total_cost": total_cost,
            "status": BOOKING_STATUS['CONFIRMED'],
            "car_details": {
                "make": car.get('make'),
                "model": car.get('model'),
                "license_plate": car.get('license_plate'),
                "type": car.get('type'),
                "price_per_day": price_per_day
            },
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "cancellation_reason": None,
            "cancellation_fee": 0,
            "payment_status": "pending",
            "booking_history": [
                {"status": BOOKING_STATUS['CONFIRMED'], "timestamp": datetime.utcnow(), "note": "Booking created"}
            ]
        }
        
        # Insert booking
        bookings_collection.insert_one(booking)
        
        # Update car document with booking reference
        cars_collection.update_one(
            {"id": car_id},
            {
                "$push": {"bookings": {
                    "booking_id": booking_id,
                    "user_id": user_id,
                    "start_date": start_date,
                    "end_date": end_date,
                    "status": BOOKING_STATUS['CONFIRMED']
                }},
                "$set": {"updated_at": datetime.utcnow()}
            }
        )
        
        # Update car availability
        update_car_availability(car_id)
        
        return jsonify({
            "success": True,
            "message": "Booking created successfully",
            "booking": {
                "booking_id": booking_id,
                "car_id": car_id,
                "car_name": f"{car.get('make')} {car.get('model')}",
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "total_cost": total_cost,
                "status": BOOKING_STATUS['CONFIRMED'],
                "payment_status": "pending"
            }
        }), 201
        
    except Exception as e:
        print(f"❌ Error: {e}")
        return jsonify({"success": False, "error": str(e)}), 500

@booking_bp.route('/api/bookings/<booking_id>', methods=['GET'])
def get_booking(booking_id):
    try:
        booking = bookings_collection.find_one({"booking_id": booking_id})
        if not booking:
            return jsonify({"success": False, "error": "Booking not found"}), 404
        
        booking['_id'] = str(booking['_id'])
        if isinstance(booking.get('start_date'), datetime):
            booking['start_date'] = booking['start_date'].isoformat()
        if isinstance(booking.get('end_date'), datetime):
            booking['end_date'] = booking['end_date'].isoformat()
        if isinstance(booking.get('created_at'), datetime):
            booking['created_at'] = booking['created_at'].isoformat()
        if isinstance(booking.get('updated_at'), datetime):
            booking['updated_at'] = booking['updated_at'].isoformat()
        
        return jsonify({"success": True, "booking": booking}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@booking_bp.route('/api/bookings/<booking_id>/cancel', methods=['PUT'])
def cancel_booking(booking_id):
    try:
        data = request.json or {}
        reason = data.get('reason', 'No reason provided')
        
        booking = bookings_collection.find_one({"booking_id": booking_id})
        if not booking:
            return jsonify({"success": False, "error": "Booking not found"}), 404
        
        if booking['status'] in [BOOKING_STATUS['COMPLETED'], BOOKING_STATUS['CANCELLED']]:
            return jsonify({"success": False, "error": f"Booking is already {booking['status']}"}), 400
        
        # Calculate cancellation fee
        current_time = datetime.now()
        time_until_start = booking['start_date'] - current_time
        cancellation_fee = 0
        
        if time_until_start < timedelta(hours=24):
            cancellation_fee = booking['total_cost'] * 0.2
        elif time_until_start < timedelta(hours=48):
            cancellation_fee = booking['total_cost'] * 0.1
        
        # Update booking
        bookings_collection.update_one(
            {"booking_id": booking_id},
            {"$set": {
                "status": BOOKING_STATUS['CANCELLED'],
                "cancellation_reason": reason,
                "cancellation_fee": cancellation_fee,
                "cancelled_at": datetime.utcnow(),
                "updated_at": datetime.utcnow()
            }}
        )
        
        # Remove booking from car
        cars_collection.update_one(
            {"id": booking['car_id']},
            {
                "$pull": {"bookings": {"booking_id": booking_id}},
                "$set": {"updated_at": datetime.utcnow()}
            }
        )
        
        update_car_availability(booking['car_id'])
        
        return jsonify({
            "success": True,
            "message": "Booking cancelled successfully",
            "booking_id": booking_id,
            "cancellation_fee": cancellation_fee,
            "refund_amount": booking['total_cost'] - cancellation_fee
        }), 200
        
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@booking_bp.route('/api/users/<user_id>/bookings', methods=['GET'])
def get_user_bookings(user_id):
    try:
        status_filter = request.args.get('status')
        query = {"user_id": user_id}
        if status_filter:
            query["status"] = status_filter
        
        bookings = list(bookings_collection.find(query).sort("created_at", -1))
        
        formatted = []
        for b in bookings:
            formatted.append({
                "booking_id": b["booking_id"],
                "car_id": b["car_id"],
                "car_name": f"{b.get('car_details', {}).get('make', '')} {b.get('car_details', {}).get('model', '')}",
                "start_date": b["start_date"].isoformat() if isinstance(b["start_date"], datetime) else b["start_date"],
                "end_date": b["end_date"].isoformat() if isinstance(b["end_date"], datetime) else b["end_date"],
                "total_cost": b["total_cost"],
                "status": b["status"],
                "payment_status": b.get("payment_status", "pending")
            })
        
        return jsonify({
            "success": True,
            "user_id": user_id,
            "total_bookings": len(formatted),
            "bookings": formatted
        }), 200
        
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@booking_bp.route('/api/bookings/stats', methods=['GET'])
def get_booking_stats():
    try:
        total = bookings_collection.count_documents({})
        active = bookings_collection.count_documents({
            "status": {"$in": [BOOKING_STATUS['CONFIRMED'], BOOKING_STATUS['ACTIVE']]}
        })
        completed = bookings_collection.count_documents({"status": BOOKING_STATUS['COMPLETED']})
        cancelled = bookings_collection.count_documents({"status": BOOKING_STATUS['CANCELLED']})
        
        pipeline = [
            {"$match": {"status": {"$in": [BOOKING_STATUS['CONFIRMED'], BOOKING_STATUS['ACTIVE'], BOOKING_STATUS['COMPLETED']]}}},
            {"$group": {"_id": None, "total_revenue": {"$sum": "$total_cost"}, "total_fees": {"$sum": "$cancellation_fee"}}}
        ]
        revenue = list(bookings_collection.aggregate(pipeline))
        
        return jsonify({
            "success": True,
            "stats": {
                "total_bookings": total,
                "active_bookings": active,
                "completed_bookings": completed,
                "cancelled_bookings": cancelled,
                "total_revenue": revenue[0]['total_revenue'] if revenue else 0,
                "total_cancellation_fees": revenue[0]['total_fees'] if revenue else 0,
                "completion_rate": (completed / total * 100) if total > 0 else 0,
                "cancellation_rate": (cancelled / total * 100) if total > 0 else 0
            },
            "period": "all_time",
            "generated_at": datetime.utcnow().isoformat()
        }), 200
        
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@booking_bp.route('/api/test-booking', methods=['GET'])
def test_booking():
    return jsonify({"success": True, "message": "Booking routes are working!"})