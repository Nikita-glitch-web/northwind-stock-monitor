-- 1. Active products above 20, most expensive first.
SELECT ProductName, UnitPrice
FROM Products
WHERE Discontinued = 0 AND UnitPrice > 20
ORDER BY UnitPrice DESC, ProductID;

-- 2. Seafood catalog.
SELECT p.ProductName, c.CategoryName
FROM Products AS p
JOIN Categories AS c ON c.CategoryID = p.CategoryID
WHERE c.CategoryName = 'Seafood'
ORDER BY p.ProductName;

-- 3. Active products at or below their reorder level.
SELECT p.ProductName, c.CategoryName, s.CompanyName, s.Country
FROM Products AS p
JOIN Categories AS c ON c.CategoryID = p.CategoryID
JOIN Suppliers AS s ON s.SupplierID = p.SupplierID
WHERE p.Discontinued = 0 AND p.UnitsInStock <= p.ReorderLevel
ORDER BY p.ProductName;
