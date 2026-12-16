export class Product {
  constructor(record, categoryName, supplierName, country) {
    const { ProductID, ProductName, CategoryID, Discontinued, UnitsInStock, ReorderLevel, UnitPrice } = record;
    // OData decimal values may arrive as JSON numbers or decimal strings.
    const price = typeof UnitPrice === 'string' && UnitPrice.trim() ? Number(UnitPrice) : UnitPrice;
    if (!Number.isInteger(ProductID) || typeof ProductName !== 'string' ||
        typeof Discontinued !== 'boolean' || !Number.isFinite(price) ||
        !Number.isInteger(UnitsInStock) || !Number.isInteger(ReorderLevel)) {
      throw new Error('Некоректні дані товару.');
    }
    this.ProductID = ProductID;
    this.ProductName = ProductName;
    this.CategoryID = CategoryID;
    this.Discontinued = Discontinued;
    this.UnitPrice = price;
    this.UnitsInStock = UnitsInStock;
    this.ReorderLevel = ReorderLevel;
    this.UnitsOnOrder = Number.isInteger(record.UnitsOnOrder) ? record.UnitsOnOrder : null;
    this.country = country;
    this.categoryName = categoryName;
    this.supplierName = supplierName;
  }

  needsReorder() {
    return !this.Discontinued && this.UnitsInStock <= this.ReorderLevel;
  }

  get status() {
    if (this.Discontinued) return 'Знято з продажу';
    return this.needsReorder() ? 'Потребує дозамовлення' : 'Достатньо';
  }

  get stockValue() {
    return this.UnitPrice * this.UnitsInStock;
  }
}
