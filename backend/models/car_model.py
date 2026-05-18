# models/car_model.py
from datetime import datetime
from bson import ObjectId

class CarModel:
    """Car Model with schema definition and helper methods"""
    
    # Booking status constants
    BOOKING_STATUS = {
        'PENDING': 'pending',
        'CONFIRMED': 'confirmed',
        'ACTIVE': 'active',
        'COMPLETED': 'completed',
        'CANCELLED': 'cancelled',
        'NO_SHOW': 'no_show'
    }
    
    @staticmethod
    def get_car_schema():
        """Return the car document schema"""
        return {
            "carID": "CAR001",  # Unique identifier
            "name": "Swift Dzire",
            "type": "Sedan",
            "pickup_location": "Bhubaneswar",
            "current_location": {
                "type": "Point",
                "coordinates": [85.8245, 20.2961]  # [longitude, latitude]
            },
            "status": "available",  # available, booked, maintenance
            "price_per_hour": 150,
            "price_per_day": 1200,
            "bookings": [
                {
                    "booking_id": "BOOK123",
                    "start_date": None,  # datetime object
                    "end_date": None,    # datetime object
                    "user_id": "USER456",
                    "status": "confirmed"
                }
            ],
            "features": ["AC", "Music System"],
            "seating_capacity": 5,
            "fuel_type": "Petrol",
            "transmission": "Manual",
            "mileage": "20 km/l",
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow()
        }
    
    @staticmethod
    def create_car_document(car_data):
        """Create a new car document with defaults"""
        default_schema = CarModel.get_car_schema()
        
        # Update default schema with provided data
        car_document = {
            "carID": car_data.get("carID"),
            "name": car_data.get("name", default_schema["name"]),
            "type": car_data.get("type", default_schema["type"]),
            "pickup_location": car_data.get("pickup_location", default_schema["pickup_location"]),
            "current_location": car_data.get("current_location", default_schema["current_location"]),
            "status": car_data.get("status", "available"),
            "price_per_hour": car_data.get("price_per_hour", default_schema["price_per_hour"]),
            "price_per_day": car_data.get("price_per_day", default_schema["price_per_day"]),
            "bookings": car_data.get("bookings", []),
            "features": car_data.get("features", default_schema["features"]),
            "seating_capacity": car_data.get("seating_capacity", default_schema["seating_capacity"]),
            "fuel_type": car_data.get("fuel_type", default_schema["fuel_type"]),
            "transmission": car_data.get("transmission", "Manual"),
            "mileage": car_data.get("mileage", "20 km/l"),
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow()
        }
        
        return car_document
    
    @staticmethod
    def format_car_response(car):
        """Format car document for API response"""
        if not car:
            return None
            
        # Convert ObjectId to string
        if '_id' in car:
            car['_id'] = str(car['_id'])
        
        # Format bookings for response
        formatted_bookings = []
        for booking in car.get('bookings', []):
            formatted_booking = {
                "booking_id": booking["booking_id"],
                "user_id": booking.get("user_id"),
                "start_date": booking["start_date"].isoformat() if isinstance(booking.get("start_date"), datetime) else booking.get("start_date"),
                "end_date": booking["end_date"].isoformat() if isinstance(booking.get("end_date"), datetime) else booking.get("end_date"),
                "status": booking.get("status")
            }
            formatted_bookings.append(formatted_booking)
        
        return {
            "carID": car.get("carID"),
            "name": car.get("name"),
            "type": car.get("type"),
            "pickup_location": car.get("pickup_location"),
            "status": car.get("status"),
            "price_per_hour": car.get("price_per_hour"),
            "price_per_day": car.get("price_per_day"),
            "features": car.get("features", []),
            "seating_capacity": car.get("seating_capacity"),
            "fuel_type": car.get("fuel_type"),
            "transmission": car.get("transmission"),
            "mileage": car.get("mileage"),
            "current_location": car.get("current_location"),
            "active_bookings": [
                {
                    "booking_id": b["booking_id"],
                    "start_date": b["start_date"],
                    "end_date": b["end_date"]
                }
                for b in formatted_bookings
                if b.get("status") in [CarModel.BOOKING_STATUS['CONFIRMED'], CarModel.BOOKING_STATUS['ACTIVE']]
            ],
            "created_at": car.get("created_at").isoformat() if isinstance(car.get("created_at"), datetime) else car.get("created_at"),
            "updated_at": car.get("updated_at").isoformat() if isinstance(car.get("updated_at"), datetime) else car.get("updated_at")
        }