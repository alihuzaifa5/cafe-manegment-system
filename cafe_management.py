from __future__ import annotations
import csv
import json
import os
from datetime import datetime

try:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    HAS_OPENPYXL = True
except ImportError:
    HAS_OPENPYXL = False

CURRENCY = "PKR"  
LOW_STOCK_THRESHOLD = 5
TAX_RATE = 0.05  # 5% sales tax

# Admin login credentials (change these anytime)
ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "admin123"

# Valid customer promo codes (code: discount percentage)
PROMO_CODES = {
    "CAFE10": 10.0,
    "WELCOME15": 15.0,
}


class MenuItem:
    """Represents a single menu item and its current inventory stock."""

    def __init__(self, item_id: str, name: str, category: str, price: float, stock: int):
        self.item_id = item_id
        self.name = name
        self.category = category
        self.price = round(float(price), 2)
        self.stock = int(stock)

    def to_dict(self) -> dict:
        return {
            "item_id": self.item_id,
            "name": self.name,
            "category": self.category,
            "price": self.price,
            "stock": self.stock,
        }

    @classmethod
    def from_dict(cls, data: dict) -> MenuItem:
        return cls(
            item_id=data["item_id"],
            name=data["name"],
            category=data["category"],
            price=data["price"],
            stock=data["stock"],
        )


class Customer:
    """Represents a registered cafe customer and their purchase history summary."""

    def __init__(
        self,
        customer_id: str,
        name: str,
        phone: str,
        email: str = "",
        total_orders: int = 0,
        total_spent: float = 0.0,
        loyalty_points: int = 0,
        joined_on: str | None = None,
    ):
        self.customer_id = customer_id
        self.name = name
        self.phone = phone
        self.email = email
        self.total_orders = int(total_orders)
        self.total_spent = round(float(total_spent), 2)
        self.loyalty_points = int(loyalty_points)
        self.joined_on = joined_on or datetime.now().strftime("%Y-%m-%d")

    def record_purchase(self, amount: float):
        self.total_orders += 1
        self.total_spent = round(self.total_spent + amount, 2)
        self.loyalty_points += int(amount)

    def to_dict(self) -> dict:
        return {
            "customer_id": self.customer_id,
            "name": self.name,
            "phone": self.phone,
            "email": self.email,
            "total_orders": self.total_orders,
            "total_spent": self.total_spent,
            "loyalty_points": self.loyalty_points,
            "joined_on": self.joined_on,
        }

    @classmethod
    def from_dict(cls, data: dict) -> Customer:
        return cls(
            customer_id=data["customer_id"],
            name=data["name"],
            phone=data["phone"],
            email=data.get("email", ""),
            total_orders=data.get("total_orders", 0),
            total_spent=data.get("total_spent", 0.0),
            loyalty_points=data.get("loyalty_points", 0),
            joined_on=data.get("joined_on"),
        )


class Order:
    """Represents a customer order, billing calculations, and receipt formatting."""

    def __init__(
        self,
        order_id: str,
        customer_name: str,
        customer_id: str = "WALK-IN",
        customer_phone: str = "N/A",
        discount_percent: float = 0.0,
    ):
        self.order_id = order_id
        self.customer_id = customer_id
        self.customer_name = customer_name or "Walk-in Customer"
        self.customer_phone = customer_phone or "N/A"
        self.timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.items = []
        self.discount_percent = max(0.0, min(discount_percent, 100.0))

    def add_item(self, menu_item: MenuItem, quantity: int):
        for entry in self.items:
            if entry["item_id"] == menu_item.item_id:
                entry["quantity"] += quantity
                entry["line_total"] = round(entry["unit_price"] * entry["quantity"], 2)
                return

        self.items.append({
            "item_id": menu_item.item_id,
            "name": menu_item.name,
            "unit_price": menu_item.price,
            "quantity": quantity,
            "line_total": round(menu_item.price * quantity, 2),
        })

    def get_cart_quantity(self, item_id: str) -> int:
        for entry in self.items:
            if entry["item_id"] == item_id:
                return entry["quantity"]
        return 0

    @property
    def subtotal(self) -> float:
        return round(sum(item["line_total"] for item in self.items), 2)

    @property
    def discount_amount(self) -> float:
        return round(self.subtotal * (self.discount_percent / 100), 2)

    @property
    def tax_amount(self) -> float:
        taxable = self.subtotal - self.discount_amount
        return round(taxable * TAX_RATE, 2)

    @property
    def grand_total(self) -> float:
        return round((self.subtotal - self.discount_amount) + self.tax_amount, 2)

    def to_dict(self) -> dict:
        return {
            "order_id": self.order_id,
            "customer_id": self.customer_id,
            "customer_name": self.customer_name,
            "customer_phone": self.customer_phone,
            "timestamp": self.timestamp,
            "items": self.items,
            "subtotal": self.subtotal,
            "discount_percent": self.discount_percent,
            "discount_amount": self.discount_amount,
            "tax_amount": self.tax_amount,
            "grand_total": self.grand_total,
        }

    def format_bill(self) -> str:
        width = 48
        lines = [
            "=" * width,
            f"{'BREW & BYTE CAFE':^{width}}",
            f"{'CUSTOMER RECEIPT':^{width}}",
            "=" * width,
            f"Order ID : {self.order_id}",
            f"Date/Time: {self.timestamp}",
            f"Customer : {self.customer_name} ({self.customer_id})",
            f"Phone    : {self.customer_phone}",
            "-" * width,
            f"{'Item':<20} {'Qty':>4} {'Price':>10} {'Total':>11}",
            "-" * width,
        ]
        for item in self.items:
            name = item["name"][:20]
            price_str = f"{CURRENCY}{item['unit_price']:.2f}"
            total_str = f"{CURRENCY}{item['line_total']:.2f}"
            lines.append(f"{name:<20} {item['quantity']:>4} {price_str:>10} {total_str:>11}")

        lines.extend([
            "-" * width,
            f"{'Subtotal:':<35} {CURRENCY}{self.subtotal:>10.2f}",
            f"{f'Discount ({self.discount_percent:.0f}%):':<35} -{CURRENCY}{self.discount_amount:>9.2f}",
            f"{f'Tax ({int(TAX_RATE * 100)}%):':<35} {CURRENCY}{self.tax_amount:>10.2f}",
            "=" * width,
            f"{'GRAND TOTAL:':<35} {CURRENCY}{self.grand_total:>10.2f}",
            "=" * width,
            f"{'Thank you for visiting!':^{width}}",
        ])
        return "\n".join(lines)


class StorageManager:
    """Manages JSON file persistence for menu, customers, and sales history."""

    def __init__(
        self,
        menu_file="menu_inventory.json",
        sales_file="sales.json",
        customers_file="customers.json",
    ):
        self.menu_file = menu_file
        self.sales_file = sales_file
        self.customers_file = customers_file

    def load_menu(self) -> list[MenuItem]:
        if not os.path.exists(self.menu_file):
            default_items = [
                MenuItem("M101", "Espresso", "Coffee", 3.00, 25),
                MenuItem("M102", "Cappuccino", "Coffee", 4.50, 20),
                MenuItem("M103", "Iced Latte", "Coffee", 4.75, 18),
                MenuItem("M104", "Masala Chai", "Tea", 2.50, 30),
                MenuItem("M105", "Butter Croissant", "Bakery", 3.25, 12),
                MenuItem("M106", "Club Sandwich", "Snacks", 6.50, 10),
                MenuItem("M107", "Chocolate Brownie", "Dessert", 3.75, 4),
            ]
            self.save_menu(default_items)
            return default_items

        with open(self.menu_file, "r", encoding="utf-8") as file:
            data = json.load(file)
            return [MenuItem.from_dict(item) for item in data]

    def save_menu(self, menu_items: list[MenuItem]):
        with open(self.menu_file, "w", encoding="utf-8") as file:
            json.dump([item.to_dict() for item in menu_items], file, indent=4)

    def load_customers(self) -> list[Customer]:
        if not os.path.exists(self.customers_file):
            self.save_customers([])
            return []

        with open(self.customers_file, "r", encoding="utf-8") as file:
            data = json.load(file)
            return [Customer.from_dict(c) for c in data]

    def save_customers(self, customers: list[Customer]):
        with open(self.customers_file, "w", encoding="utf-8") as file:
            json.dump([c.to_dict() for c in customers], file, indent=4)

    def load_sales(self) -> list[dict]:
        if not os.path.exists(self.sales_file):
            self.save_sales([])
            return []

        with open(self.sales_file, "r", encoding="utf-8") as file:
            return json.load(file)

    def save_sales(self, sales_records: list[dict]):
        with open(self.sales_file, "w", encoding="utf-8") as file:
            json.dump(sales_records, file, indent=4)

    def save_receipt_file(self, order: Order) -> str:
        os.makedirs("receipts", exist_ok=True)
        filepath = os.path.join("receipts", f"bill_{order.order_id}.txt")
        with open(filepath, "w", encoding="utf-8") as file:
            file.write(order.format_bill())
        return filepath


class ExcelExporter:
    """Exports sales, customers, and inventory to Excel (.xlsx) or CSV for supervisor review."""

    EXCEL_FILENAME = "Cafe_Supervisor_Records.xlsx"

    @staticmethod
    def _style_sheet(ws):
        header_font = Font(bold=True, color="FFFFFF")
        header_fill = PatternFill(start_color="2F5597", end_color="2F5597", fill_type="solid")
        for cell in ws[1]:
            cell.font = header_font
            cell.fill = header_fill

        for col in ws.columns:
            max_len = max(len(str(cell.value or "")) for cell in col)
            ws.column_dimensions[col[0].column_letter].width = min(max_len + 4, 45)

    @classmethod
    def export(cls, menu: list[MenuItem], customers: list[Customer], sales: list[dict]) -> str:
        sales_headers = [
            "Order ID", "Date & Time", "Customer ID", "Customer Name", "Phone",
            "Items Purchased", "Subtotal", "Discount", "Tax", "Grand Total"
        ]
        sales_rows = []
        for s in sales:
            items_summary = ", ".join(f"{i['name']} (x{i['quantity']})" for i in s["items"])
            sales_rows.append([
                s["order_id"],
                s["timestamp"],
                s.get("customer_id", "WALK-IN"),
                s.get("customer_name", "Walk-in Customer"),
                s.get("customer_phone", "N/A"),
                items_summary,
                s["subtotal"],
                s["discount_amount"],
                s["tax_amount"],
                s["grand_total"],
            ])

        customer_headers = [
            "Customer ID", "Name", "Phone", "Email",
            "Joined On", "Total Orders", "Total Spent", "Loyalty Points"
        ]
        customer_rows = [
            [
                c.customer_id, c.name, c.phone, c.email or "N/A",
                c.joined_on, c.total_orders, c.total_spent, c.loyalty_points
            ]
            for c in customers
        ]

        menu_headers = ["Item ID", "Item Name", "Category", "Price", "Stock", "Status"]
        menu_rows = [
            [
                m.item_id, m.name, m.category, m.price, m.stock,
                "LOW STOCK" if m.stock <= LOW_STOCK_THRESHOLD else "OK"
            ]
            for m in menu
        ]

        if HAS_OPENPYXL:
            try:
                wb = Workbook()

                ws_sales = wb.active
                ws_sales.title = "Sales Records"
                ws_sales.append(sales_headers)
                for row in sales_rows:
                    ws_sales.append(row)
                cls._style_sheet(ws_sales)

                ws_customers = wb.create_sheet("Customer Records")
                ws_customers.append(customer_headers)
                for row in customer_rows:
                    ws_customers.append(row)
                cls._style_sheet(ws_customers)

                ws_menu = wb.create_sheet("Menu & Inventory")
                ws_menu.append(menu_headers)
                for row in menu_rows:
                    ws_menu.append(row)
                cls._style_sheet(ws_menu)

                wb.save(cls.EXCEL_FILENAME)
                return f"Excel file updated: {cls.EXCEL_FILENAME}"
            except PermissionError:
                return f"Could not update '{cls.EXCEL_FILENAME}' because it is open in Excel. Close it and try again."
        else:
            folder = "excel_exports"
            os.makedirs(folder, exist_ok=True)
            files_data = [
                ("sales_records.csv", sales_headers, sales_rows),
                ("customer_records.csv", customer_headers, customer_rows),
                ("menu_inventory.csv", menu_headers, menu_rows),
            ]
            try:
                for fname, headers, rows in files_data:
                    with open(os.path.join(folder, fname), "w", newline="", encoding="utf-8") as f:
                        writer = csv.writer(f)
                        writer.writerow(headers)
                        writer.writerows(rows)
                return f"Excel-compatible CSV files saved in '{folder}/'."
            except PermissionError:
                return f"Close any open CSV files in '{folder}/' and try again."


class ReportGenerator:
    """Generates sales performance and inventory status reports."""

    @staticmethod
    def build_sales_report(sales: list[dict], only_today: bool = False) -> str:
        today_str = datetime.now().strftime("%Y-%m-%d")
        filtered_sales = (
            [s for s in sales if s["timestamp"].startswith(today_str)]
            if only_today
            else sales
        )

        title = f"DAILY SALES REPORT ({today_str})" if only_today else "ALL-TIME SALES REPORT"
        if not filtered_sales:
            return f"\n--- {title} ---\nNo sales records found for this period.\n"

        total_orders = len(filtered_sales)
        total_revenue = sum(s["grand_total"] for s in filtered_sales)
        total_tax = sum(s["tax_amount"] for s in filtered_sales)
        total_discount = sum(s["discount_amount"] for s in filtered_sales)
        avg_order = total_revenue / total_orders

        item_stats = {}
        total_items_sold = 0
        for sale in filtered_sales:
            for item in sale["items"]:
                name = item["name"]
                qty = item["quantity"]
                rev = item["line_total"]
                total_items_sold += qty
                if name not in item_stats:
                    item_stats[name] = {"qty": 0, "revenue": 0.0}
                item_stats[name]["qty"] += qty
                item_stats[name]["revenue"] += rev

        top_items = sorted(item_stats.items(), key=lambda x: x[1]["qty"], reverse=True)

        lines = [
            "\n" + "=" * 52,
            f"{title:^52}",
            "=" * 52,
            f"Total Orders      : {total_orders}",
            f"Total Items Sold  : {total_items_sold}",
            f"Total Discounts   : {CURRENCY}{total_discount:.2f}",
            f"Total Tax         : {CURRENCY}{total_tax:.2f}",
            f"Total Net Revenue : {CURRENCY}{total_revenue:.2f}",
            f"Avg. Order Value  : {CURRENCY}{avg_order:.2f}",
            "-" * 52,
            f"{'Top-Selling Items':<25} {'Qty Sold':>10} {'Revenue':>14}",
            "-" * 52,
        ]

        for name, stats in top_items:
            rev_str = f"{CURRENCY}{stats['revenue']:.2f}"
            lines.append(f"{name[:25]:<25} {stats['qty']:>10} {rev_str:>14}")

        lines.append("=" * 52)
        return "\n".join(lines)


class CafeManagementSystem:
    """Main application controller with separate Customer and Admin portals."""

    def __init__(self):
        self.storage = StorageManager()
        self.menu = self.storage.load_menu()
        self.customers = self.storage.load_customers()
        self.sales = self.storage.load_sales()
        ExcelExporter.export(self.menu, self.customers, self.sales)

    def _sync_excel(self) -> str:
        return ExcelExporter.export(self.menu, self.customers, self.sales)

    # ---------- Input Helpers ----------
    @staticmethod
    def _input_int(prompt: str, min_val: int = 0) -> int:
        while True:
            try:
                value = int(input(prompt).strip())
                if value < min_val:
                    print(f"Please enter a number >= {min_val}.")
                    continue
                return value
            except ValueError:
                print("Invalid input. Please enter a whole number.")

    @staticmethod
    def _input_float(prompt: str, min_val: float = 0.0) -> float:
        while True:
            try:
                value = float(input(prompt).strip())
                if value < min_val:
                    print(f"Please enter a value >= {min_val}.")
                    continue
                return value
            except ValueError:
                print("Invalid input. Please enter a valid number.")

    def _find_item(self, item_id: str) -> MenuItem | None:
        item_id = item_id.strip().upper()
        for item in self.menu:
            if item.item_id == item_id:
                return item
        return None

    def _find_customer_by_phone(self, phone: str) -> Customer | None:
        phone = phone.strip()
        for customer in self.customers:
            if customer.phone == phone:
                return customer
        return None

    def _next_menu_id(self) -> str:
        if not self.menu:
            return "M101"
        max_num = max(int(item.item_id[1:]) for item in self.menu if item.item_id[1:].isdigit())
        return f"M{max_num + 1}"

    def _next_customer_id(self) -> str:
        if not self.customers:
            return "C101"
        max_num = max(int(c.customer_id[1:]) for c in self.customers if c.customer_id[1:].isdigit())
        return f"C{max_num + 1}"

    def _next_order_id(self) -> str:
        return f"ORD-{len(self.sales) + 1:04d}"

    # ---------- Menu Displays ----------
    def display_menu(self, is_admin: bool = False):
        print("\n" + "=" * 68)
        if is_admin:
            print(f"{'ID':<6} {'Item Name':<22} {'Category':<12} {'Price':>10} {'Stock':>10}")
        else:
            print(f"{'ID':<6} {'Item Name':<22} {'Category':<12} {'Price':>10} {'Status':>12}")
        print("-" * 68)

        if not self.menu:
            print("Menu is currently empty.")
        else:
            for item in self.menu:
                price_str = f"{CURRENCY}{item.price:.2f}"
                if is_admin:
                    flag = " !" if item.stock <= LOW_STOCK_THRESHOLD else ""
                    print(f"{item.item_id:<6} {item.name[:22]:<22} {item.category[:12]:<12} {price_str:>10} {item.stock:>8}{flag}")
                else:
                    status = "Available" if item.stock > 0 else "Out of Stock"
                    print(f"{item.item_id:<6} {item.name[:22]:<22} {item.category[:12]:<12} {price_str:>10} {status:>12}")

        print("=" * 68)
        if is_admin:
            print(f"('!' indicates low stock <= {LOW_STOCK_THRESHOLD})")

    # ---------- Shared Order Processing ----------
    def take_order(self, is_admin: bool = False):
        self.display_menu(is_admin=is_admin)
        phone = input("\nEnter Phone Number (press Enter for Walk-in): ").strip()
        customer = None

        if phone:
            customer = self._find_customer_by_phone(phone)
            if customer:
                print(
                    f"Welcome back, {customer.name}! "
                    f"(Orders: {customer.total_orders} | Loyalty Points: {customer.loyalty_points})"
                )
            else:
                print("New customer detected. Creating your profile...")
                name = input("Your Name: ").strip() or "Unnamed Customer"
                email = input("Email (optional, press Enter to skip): ").strip()
                customer = Customer(self._next_customer_id(), name, phone, email)
                self.customers.append(customer)
                self.storage.save_customers(self.customers)
                print(f"Profile created for '{customer.name}' (ID: {customer.customer_id}).")

        if customer:
            order = Order(
                order_id=self._next_order_id(),
                customer_name=customer.name,
                customer_id=customer.customer_id,
                customer_phone=customer.phone,
            )
        else:
            order = Order(order_id=self._next_order_id(), customer_name="Walk-in Customer")

        while True:
            item_id = input("Enter Item ID to add (or 'done' to checkout, 'cancel' to abort): ").strip()
            if item_id.lower() == "cancel":
                print("Order canceled.")
                return
            if item_id.lower() == "done":
                break

            item = self._find_item(item_id)
            if not item:
                print("Item ID not found. Try again.")
                continue

            already_in_cart = order.get_cart_quantity(item.item_id)
            available = item.stock - already_in_cart
            if available <= 0:
                print(f"Sorry, '{item.name}' is currently out of stock!")
                continue

            qty = self._input_int(f"Quantity for '{item.name}': ", 1)
            if qty > available:
                print(f"Sorry, only {available} available right now.")
                continue

            order.add_item(item, qty)
            print(f"Added {qty} x {item.name} to your cart.")

        if not order.items:
            print("No items added. Returning to menu.")
            return

        # Discount handling: Admin can set custom %, Customers can only use valid Promo Codes
        if is_admin:
            discount = self._input_float("Apply staff discount % (0 for none): ", 0.0)
            order.discount_percent = min(discount, 100.0)
        else:
            promo = input("Have a promo code? (Enter code or press Enter to skip): ").strip().upper()
            if promo:
                if promo in PROMO_CODES:
                    order.discount_percent = PROMO_CODES[promo]
                    print(f"Promo code '{promo}' applied ({order.discount_percent:.0f}% off)!")
                else:
                    print("Invalid promo code. Proceeding without discount.")

        # Deduct stock and save JSON files
        for cart_item in order.items:
            menu_obj = self._find_item(cart_item["item_id"])
            if menu_obj:
                menu_obj.stock -= cart_item["quantity"]
        self.storage.save_menu(self.menu)

        if customer:
            customer.record_purchase(order.grand_total)
            self.storage.save_customers(self.customers)

        self.sales.append(order.to_dict())
        self.storage.save_sales(self.sales)

        # Auto-sync Excel for supervisor
        excel_msg = self._sync_excel()

        # Display and save receipt
        receipt = order.format_bill()
        print("\n" + receipt)
        filepath = self.storage.save_receipt_file(order)
        print(f"\nReceipt saved to: {filepath}")
        if is_admin:
            print(excel_msg)

    # ==========================================================
    #                    CUSTOMER PORTAL
    # ==========================================================
    def view_my_history(self):
        phone = input("\nEnter your exact registered Phone Number: ").strip()
        if not phone:
            print("Phone number is required.")
            return

        customer = self._find_customer_by_phone(phone)
        if not customer:
            print("No account found with that phone number.")
            return

        print("\n" + "=" * 54)
        print(f"MY PROFILE: {customer.name} ({customer.customer_id})")
        print("=" * 54)
        print(f"Phone          : {customer.phone}")
        print(f"Email          : {customer.email or 'N/A'}")
        print(f"Member Since   : {customer.joined_on}")
        print(f"Total Orders   : {customer.total_orders}")
        print(f"Total Spent    : {CURRENCY}{customer.total_spent:.2f}")
        print(f"Loyalty Points : {customer.loyalty_points}")
        print("-" * 54)
        print("MY ORDER HISTORY:")

        history = [s for s in self.sales if s.get("customer_id") == customer.customer_id]
        if not history:
            print("  You have not placed any orders yet.")
        else:
            for order in history:
                items_str = ", ".join(f"{i['name']} x{i['quantity']}" for i in order["items"])
                print(f"  - {order['order_id']} | {order['timestamp']} | {CURRENCY}{order['grand_total']:.2f}")
                print(f"    Items: {items_str}")
        print("=" * 54)

    def customer_portal(self):
        while True:
            print("\n====================================")
            print("        CUSTOMER ORDER PORTAL       ")
            print("====================================")
            print("1. View Menu")
            print("2. Place an Order")
            print("3. View My Profile & Order History")
            print("4. Back to Main Screen")
            choice = input("Choose an option (1-4): ").strip()

            if choice == "1":
                self.display_menu(is_admin=False)
            elif choice == "2":
                self.take_order(is_admin=False)
            elif choice == "3":
                self.view_my_history()
            elif choice == "4":
                break
            else:
                print("Invalid option. Please choose 1-4.")

    # ==========================================================
    #               ADMIN / MANAGEMENT PORTAL
    # ==========================================================
    def admin_login(self) -> bool:
        print("\n--- ADMIN LOGIN ---")
        for attempt in range(3):
            username = input("Username: ").strip()
            password = input("Password: ").strip()
            if username == ADMIN_USERNAME and password == ADMIN_PASSWORD:
                print("Login successful! Welcome, Admin.")
                return True
            remaining = 2 - attempt
            print(f"Invalid credentials. Attempts remaining: {remaining}")
        print("Access denied. Returning to main screen.")
        return False

    def manage_menu(self):
        while True:
            print("\n--- ADMIN: MENU MANAGEMENT ---")
            print("1. View Menu & Stock")
            print("2. Add New Menu Item")
            print("3. Update Item Price")
            print("4. Remove Menu Item")
            print("5. Back to Admin Dashboard")
            choice = input("Select option (1-5): ").strip()

            if choice == "1":
                self.display_menu(is_admin=True)
            elif choice == "2":
                name = input("Item Name: ").strip()
                category = input("Category (Coffee/Tea/Bakery/Snacks): ").strip() or "General"
                price = self._input_float(f"Price ({CURRENCY}): ", 0.01)
                stock = self._input_int("Initial Stock Quantity: ", 0)
                new_item = MenuItem(self._next_menu_id(), name, category, price, stock)
                self.menu.append(new_item)
                self.storage.save_menu(self.menu)
                self._sync_excel()
                print(f"Added '{new_item.name}' with ID {new_item.item_id}.")
            elif choice == "3":
                self.display_menu(is_admin=True)
                item = self._find_item(input("Enter Item ID to update price: "))
                if not item:
                    print("Item not found.")
                    continue
                item.price = round(self._input_float(f"New price for {item.name} ({CURRENCY}): ", 0.01), 2)
                self.storage.save_menu(self.menu)
                self._sync_excel()
                print(f"Updated price of '{item.name}' to {CURRENCY}{item.price:.2f}.")
            elif choice == "4":
                self.display_menu(is_admin=True)
                item = self._find_item(input("Enter Item ID to remove: "))
                if not item:
                    print("Item not found.")
                    continue
                self.menu.remove(item)
                self.storage.save_menu(self.menu)
                self._sync_excel()
                print(f"Removed '{item.name}' from menu.")
            elif choice == "5":
                break
            else:
                print("Invalid choice.")

    def manage_inventory(self):
        while True:
            print("\n--- ADMIN: INVENTORY TRACKING ---")
            print("1. View Full Inventory")
            print("2. View Low-Stock Alerts")
            print("3. Restock Item")
            print("4. Back to Admin Dashboard")
            choice = input("Select option (1-4): ").strip()

            if choice == "1":
                self.display_menu(is_admin=True)
            elif choice == "2":
                low_items = [item for item in self.menu if item.stock <= LOW_STOCK_THRESHOLD]
                print(f"\n--- LOW STOCK ALERTS (<= {LOW_STOCK_THRESHOLD} units) ---")
                if not low_items:
                    print("All items are sufficiently stocked.")
                else:
                    for item in low_items:
                        print(f"[{item.item_id}] {item.name:<22} | Remaining Stock: {item.stock}")
            elif choice == "3":
                self.display_menu(is_admin=True)
                item = self._find_item(input("Enter Item ID to restock: "))
                if not item:
                    print("Item not found.")
                    continue
                added_qty = self._input_int(f"Units to add to '{item.name}': ", 1)
                item.stock += added_qty
                self.storage.save_menu(self.menu)
                self._sync_excel()
                print(f"Restocked '{item.name}'. New stock: {item.stock}")
            elif choice == "4":
                break
            else:
                print("Invalid choice.")

    def display_all_customers(self):
        print("\n" + "=" * 80)
        print(f"{'ID':<6} {'Name':<20} {'Phone':<15} {'Orders':>7} {'Total Spent':>13} {'Points':>8}")
        print("-" * 80)
        if not self.customers:
            print("No customers recorded yet.")
        else:
            for c in self.customers:
                spent_str = f"{CURRENCY}{c.total_spent:.2f}"
                print(f"{c.customer_id:<6} {c.name[:20]:<20} {c.phone[:15]:<15} {c.total_orders:>7} {spent_str:>13} {c.loyalty_points:>8}")
        print("=" * 80)

    def manage_customers(self):
        while True:
            print("\n--- ADMIN: CUSTOMER DATABASE ---")
            print("1. View All Customers")
            print("2. Register New Customer")
            print("3. Search Customer & Order History")
            print("4. Back to Admin Dashboard")
            choice = input("Select option (1-4): ").strip()

            if choice == "1":
                self.display_all_customers()
            elif choice == "2":
                phone = input("Phone Number: ").strip()
                if not phone:
                    print("Phone number is required.")
                    continue
                if self._find_customer_by_phone(phone):
                    print("A customer with this phone number already exists.")
                    continue
                name = input("Customer Name: ").strip() or "Unnamed Customer"
                email = input("Email (optional): ").strip()
                new_customer = Customer(self._next_customer_id(), name, phone, email)
                self.customers.append(new_customer)
                self.storage.save_customers(self.customers)
                self._sync_excel()
                print(f"Registered '{new_customer.name}' (ID: {new_customer.customer_id}).")
            elif choice == "3":
                query = input("Enter Customer Name or Phone to search: ").strip().lower()
                matches = [
                    c for c in self.customers
                    if query in c.name.lower() or query in c.phone.lower()
                ]
                if not matches:
                    print("No matching customers found.")
                    continue

                for c in matches:
                    print(f"\n[{c.customer_id}] {c.name} | Phone: {c.phone} | Email: {c.email or 'N/A'}")
                    print(f"Joined: {c.joined_on} | Orders: {c.total_orders} | Spent: {CURRENCY}{c.total_spent:.2f} | Points: {c.loyalty_points}")
                    history = [s for s in self.sales if s.get("customer_id") == c.customer_id]
                    if not history:
                        print("  Order History: No orders yet.")
                    else:
                        print("  Order History:")
                        for order in history:
                            print(f"   - {order['order_id']} | {order['timestamp']} | Total: {CURRENCY}{order['grand_total']:.2f}")
            elif choice == "4":
                break
            else:
                print("Invalid choice.")

    def view_reports(self):
        while True:
            print("\n--- ADMIN: SALES REPORTS & EXCEL EXPORT ---")
            print("1. Today's Sales Report")
            print("2. All-Time Sales Report")
            print("3. Export All-Time Report to Text File")
            print("4. Export All Records to Excel (Supervisor View)")
            print("5. Back to Admin Dashboard")
            choice = input("Select option (1-5): ").strip()

            if choice == "1":
                print(ReportGenerator.build_sales_report(self.sales, only_today=True))
            elif choice == "2":
                print(ReportGenerator.build_sales_report(self.sales, only_today=False))
            elif choice == "3":
                report_text = ReportGenerator.build_sales_report(self.sales, only_today=False)
                filename = f"sales_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.txt"
                with open(filename, "w", encoding="utf-8") as file:
                    file.write(report_text)
                print(f"Report exported to '{filename}'.")
            elif choice == "4":
                print(self._sync_excel())
            elif choice == "5":
                break
            else:
                print("Invalid choice.")

    def admin_portal(self):
        if not self.admin_login():
            return

        while True:
            print("\n====================================")
            print("      ADMIN / MANAGEMENT PORTAL     ")
            print("====================================")
            print("1. Manage Menu")
            print("2. Track & Restock Inventory")
            print("3. Take Order (Staff POS)")
            print("4. View All Customers & History")
            print("5. Sales Reports & Excel Export")
            print("6. Logout to Main Screen")
            choice = input("Choose an option (1-6): ").strip()

            if choice == "1":
                self.manage_menu()
            elif choice == "2":
                self.manage_inventory()
            elif choice == "3":
                self.take_order(is_admin=True)
            elif choice == "4":
                self.manage_customers()
            elif choice == "5":
                self.view_reports()
            elif choice == "6":
                self._sync_excel()
                print("Logged out of Admin Portal.")
                break
            else:
                print("Invalid option. Please choose 1-6.")

    # ---------- Main Entry Screen ----------
    def run(self):
        while True:
            print("\n====================================")
            print("       BREW & BYTE CAFE SYSTEM      ")
            print("====================================")
            print("1. Customer Portal (Order & My History)")
            print("2. Admin / Management Portal (Login Required)")
            print("3. Exit")
            choice = input("Select your portal (1-3): ").strip()

            if choice == "1":
                self.customer_portal()
            elif choice == "2":
                self.admin_portal()
            elif choice == "3":
                self._sync_excel()
                print("All data saved to JSON & Excel. Goodbye!")
                break
            else:
                print("Invalid option. Please choose 1-3.")


if __name__ == "__main__":
    app = CafeManagementSystem()
    app.run()