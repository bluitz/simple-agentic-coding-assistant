from datetime import datetime

# Function to get the current time

def get_current_time():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')
