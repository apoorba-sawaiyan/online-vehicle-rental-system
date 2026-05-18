import os
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv() # This loads the variables from .env

def get_database():
    uri = os.getenv("MONGO_URI")
    client = MongoClient(uri)
    # This will create/use a database named 'tripkart_db'
    return client['tripkart_db']