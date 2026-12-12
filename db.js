const { DatabaseSync } = require('node:sqlite'); // SQLite intégré à Node 22.13+
const path = require('path'), fs = require('fs');
const DATA = process.env.DATA_DIR || __dirname;  // chez un hébergeur : dossier du disque persistant (ex. /data)
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'commandes.db')); // ce fichier n'est jamais servi sur le web
db.exec(`
PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0, image TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, first_name TEXT NOT NULL, last_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE, phone_display TEXT NOT NULL, password_hash TEXT NOT NULL,
  address TEXT NOT NULL, city TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL, phone TEXT NOT NULL,
  city TEXT NOT NULL, address TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'nouvelle',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL, name TEXT NOT NULL, unit_price INTEGER NOT NULL, quantity INTEGER NOT NULL);
`);
if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === 'user_id'))
  db.exec('ALTER TABLE orders ADD COLUMN user_id INTEGER'); // anciennes bases
db.exec('DELETE FROM products WHERE id > 2'); // la boutique n'affiche que 2 articles
if (!db.prepare('PRAGMA table_info(products)').all().some((c) => c.name === 'old_price'))
  db.exec('ALTER TABLE products ADD COLUMN old_price INTEGER NOT NULL DEFAULT 0'); // prix barré
if (!db.prepare('PRAGMA table_info(products)').all().some((c) => c.name === 'stock'))
  db.exec('ALTER TABLE products ADD COLUMN stock INTEGER NOT NULL DEFAULT 10'); // quantité disponible
// Articles de départ (modifiables ensuite dans /admin)
const START = [
  [1, 'Interrupteur télécommandé', 'Module à fixer sur ton interrupteur mural, avec télécommande', '/uploads/article-1-depart.jpg'],
  [2, 'Grips de musculation', 'Protège-paumes en silicone, noir ou gris', '/uploads/article-2-depart.jpg'],
];
if (db.prepare('SELECT COUNT(*) AS n FROM products').get().n === 0) {
  const add = db.prepare('INSERT INTO products (id, name, description, price, image) VALUES (?, ?, ?, 2000, ?)');
  START.forEach(([id, n, d, img]) => add.run(id, n, d, img));
}
// Bases existantes : on remplit seulement les articles encore vides (jamais ceux que tu as modifiés)
const fill = db.prepare("UPDATE products SET name = ?, description = ?, price = 2000, image = ? WHERE id = ? AND name LIKE 'Article %' AND price = 0 AND image = ''");
START.forEach(([id, n, d, img]) => fill.run(n, d, img, id));
// Prix de départ, appliqués une seule fois (ensuite tout se change dans /admin) :
// article 1 : 9 000 FCFA (ancien prix 12 000 barré) ; article 2 : 4 000 FCFA (ancien prix 6 000 barré).
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'prix_v3'").get()) {
  db.exec('UPDATE products SET price = 9000, old_price = 12000 WHERE id = 1');
  db.exec('UPDATE products SET price = 4000, old_price = 6000 WHERE id = 2');
  db.exec("DELETE FROM settings WHERE key = 'announcement'");
  db.exec("INSERT INTO settings (key, value) VALUES ('prix_v3', '1')");
}
// Stock de départ, appliqué une seule fois : 6 pour l'article 1, 15 pour l'article 2 (ensuite : /admin)
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'stock_v1'").get()) {
  db.exec('UPDATE products SET stock = 6 WHERE id = 1');
  db.exec('UPDATE products SET stock = 15 WHERE id = 2');
  db.exec("INSERT INTO settings (key, value) VALUES ('stock_v1', '1')");
}
module.exports = db;
