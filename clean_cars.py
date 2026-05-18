import os
import re

try:
    from bs4 import BeautifulSoup, NavigableString
except ImportError:
    print("BeautifulSoup4 is not installed. Please install it by running:")
    print("pip install beautifulsoup4")
    exit(1)

# List of exact cars with explicit prices and local image paths
PROVIDED_ODISHA_CARS = [
    {"name": "Maruti Suzuki Swift", "image": "caRImages/car1-Maruti_Suzuki_Swift_Dzire.png", "price": 800},
    {"name": "Hyundai Creta", "image": "caRImages/car2-Hyundai_Creta.png", "price": 1500},
    {"name": "Tata Nexon EV", "image": "caRImages/car3-Tata_Nexon_EV.png", "price": 2000},
    {"name": "Mahindra Bolero", "image": "caRImages/car4-Mahindra_Bolero.png", "price": 1200},
    {"name": "Toyota Innova Crysta", "image": "caRImages/car5-Toyota_Innova_Crysta.png", "price": 2500},
    {"name": "Honda Amaze", "image": "caRImages/car6-Honda_Amaze.png", "price": 900},
    {"name": "Maruti Suzuki Ertiga", "image": "caRImages/car7-Maruti_Suzuki_Ertiga.png", "price": 1800},
    {"name": "Renault Triber", "image": "caRImages/car8-Renault_Triber.png", "price": 1100}
]

def replace_price_global(match):
    """Multiplies dollar amount by 83 for prices outside of specific car cards"""
    try:
        val = int(match.group(1).replace(',', ''))
        return f"₹{val * 83}"
    except ValueError:
        return match.group(0)

def clean_html_files():
    current_dir = "."
    files = [f for f in os.listdir(current_dir) if f.endswith('.html') and f != 'add_odisha_cars.html']
    
    odisha_cars = PROVIDED_ODISHA_CARS
    print(f"Using {len(odisha_cars)} valid cars for replacement with exact local images and prices.\n")

    for filename in files:
        file_path = os.path.join(current_dir, filename)
        
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
            
        original_content = content
        
        # 1. Change any "USA" text to "Odisha, India"
        content = re.sub(r'\bUSA\b', 'Odisha, India', content)
        content = re.sub(r'\bU\.S\.A\.\b', 'Odisha, India', content)
        
        soup = BeautifulSoup(content, 'html.parser')
        
        # 2. Find the car listing/grid/container sections
        all_containers = soup.find_all(['div', 'section', 'li', 'article'], class_=re.compile(r'car-card|booking-card|car-item|fleet-item', re.IGNORECASE))
        
        # Filter out layout cards that use 'booking-card' but aren't cars
        car_containers = []
        for c in all_containers:
            cls = " ".join(c.get('class', []))
            if 'driver-details-card' in cls or 'timeline-card' in cls or 'price-summary-card' in cls:
                continue
            car_containers.append(c)
            
        cars_swapped = []
        prices_changed = 0
        
        # Keep track of nodes that have had their explicit price set so we don't multiply them by 83 later
        nodes_with_explicit_prices = set()
        
        # 3. Replace old car entries with exact cars
        car_index = 0
        for container in car_containers:
            new_car = odisha_cars[car_index % len(odisha_cars)]
            car_index += 1
            
            # Find title element
            title_elem = container.find(['h2', 'h3', 'h4', 'h5', 'h6'])
            old_name = "Unknown Car"
            
            if title_elem:
                old_name = title_elem.get_text(strip=True)
                
                # Carefully replace the main text node while preserving inner HTML elements (like badges)
                for child in title_elem.contents:
                    if isinstance(child, NavigableString) and child.strip():
                        child.replace_with(NavigableString(new_car['name'] + " "))
                        break
                        
            # Update Image to use exact local path
            img_elem = container.find('img')
            if img_elem:
                img_elem['src'] = new_car['image']
                img_elem['alt'] = new_car['name']
                
            cars_swapped.append((old_name, new_car['name']))
            
            # Explicitly set the price within this car's container
            for text_node in container.find_all(string=True):
                new_text = str(text_node)
                changed = False
                
                if '$' in new_text:
                    new_text = re.sub(r'\$\s*([\d,]+)', f"₹{new_car['price']}", new_text)
                    changed = True
                    
                if changed and new_text != str(text_node):
                    text_node.replace_with(new_text)
                    prices_changed += 1
                    # Note this node was replaced so the global search doesn't touch it
                    nodes_with_explicit_prices.add(id(text_node.parent)) 
                    # Actually BeautifulSoup creates new nodes on replace_with, 
                    # but the old text node is removed. So it won't be in soup.find_all anymore.
            
        # 4. Change remaining dollar prices to Rupees and convert values (multiply by ~83)
        for text_node in soup.find_all(string=True):
            if text_node.parent.name in ['script', 'style']:
                continue
                
            new_text = str(text_node)
            changed = False
            
            # Find patterns like "$180" or "$ 250"
            if '$' in new_text:
                new_text = re.sub(r'\$\s*([\d,]+)', replace_price_global, new_text)
                changed = True
                
            # Find and replace the word 'Dollar(s)'
            if re.search(r'\bdollars?\b', new_text, re.IGNORECASE):
                new_text = re.sub(r'\bdollars?\b', 'Rupees', new_text, flags=re.IGNORECASE)
                changed = True
                
            if changed and new_text != str(text_node):
                text_node.replace_with(new_text)
                prices_changed += 1

        new_content = str(soup)
        
        # 5. Save modified files
        if original_content != new_content:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(new_content)
                
            # 6. Print EXACTLY what was done
            print(f"[OK] Modified {filename}:")
            for old_c, new_c in cars_swapped:
                print(f"   - Swapped: '{old_c}' -> '{new_c}'")
            if prices_changed > 0:
                print(f"   - Converted {prices_changed} price elements to Rupees")
            print("-" * 50)
            
if __name__ == "__main__":
    print("Starting exact replacement process...\n" + "="*50)
    clean_html_files()
    print("Process completed successfully!")
