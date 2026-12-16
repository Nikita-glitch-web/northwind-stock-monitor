export class Product {
  constructor(record, categoryName, supplierName) {
    Object.assign(this, record);
    this.categoryName = categoryName;
    this.supplierName = supplierName;
  }

  needsReorder() {
    return this.Discontinued === false && this.UnitsInStock <= this.ReorderLevel;
  }

  get stockValue() {
    return Number(this.UnitPrice) * this.UnitsInStock;
  }
}
