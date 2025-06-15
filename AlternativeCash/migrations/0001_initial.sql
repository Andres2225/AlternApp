-- AlternApp Initial Database Schema
-- Creating tables for the AlternApp digital wallet system

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    enrollment_number TEXT NOT NULL UNIQUE,
    user_type TEXT NOT NULL DEFAULT 'student',
    balance DECIMAL(10, 2) NOT NULL DEFAULT 0,
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Transactions table
CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    from_user_id INTEGER REFERENCES users(id) NOT NULL,
    to_user_id INTEGER REFERENCES users(id) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    concept TEXT,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Products table for store
CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL,
    image_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Purchases table for store transactions
CREATE TABLE IF NOT EXISTS purchases (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) NOT NULL,
    product_id INTEGER REFERENCES products(id) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    total_amount DECIMAL(10, 2) NOT NULL,
    receipt_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- News table for school announcements
CREATE TABLE IF NOT EXISTS news (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    author_id INTEGER REFERENCES users(id) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- System configuration table
CREATE TABLE IF NOT EXISTS system_config (
    id SERIAL PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    value TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_enrollment ON users(enrollment_number);
CREATE INDEX IF NOT EXISTS idx_transactions_from_user ON transactions(from_user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_to_user ON transactions(to_user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
CREATE INDEX IF NOT EXISTS idx_purchases_user ON purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_purchases_product ON purchases(product_id);
CREATE INDEX IF NOT EXISTS idx_news_active ON news(is_active);
CREATE INDEX IF NOT EXISTS idx_news_created_at ON news(created_at);
CREATE INDEX IF NOT EXISTS idx_system_config_key ON system_config(key);

-- Insert default admin users
INSERT INTO users (email, password, name, enrollment_number, user_type, balance) VALUES
('Alteradmin1@alternapp.com', '$2a$10$5Zj8x8yOqGzWGU5K5zKpKe5YoU5K5zKpKe5YoU5K5zKpKe5YoU5K5u', 'Alteradmin1', 'MAT-ADMIN1', 'admin', 500),
('Alteradmin2@alternapp.com', '$2a$10$5Zj8x8yOqGzWGU5K5zKpKe5YoU5K5zKpKe5YoU5K5zKpKe5YoU5K5u', 'Alteradmin2', 'MAT-ADMIN2', 'admin', 500)
ON CONFLICT (email) DO NOTHING;

-- Insert default exchange rate configuration
INSERT INTO system_config (key, value) VALUES ('exchange_rate', '300')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- Insert sample products for the store
INSERT INTO products (name, description, price, stock, category) VALUES
('Galletas María', 'Paquete individual de galletas María', 15, 50, 'Snacks'),
('Café Instantáneo', 'Sobre individual de café instantáneo', 10, 30, 'Bebidas'),
('Bolígrafo Azul', 'Bolígrafo de punta fina color azul', 8, 100, 'Útiles'),
('Agua Embotellada', 'Botella de agua 500ml', 5, 75, 'Bebidas'),
('Cuaderno Rayado', 'Cuaderno de 100 hojas rayado', 25, 40, 'Útiles'),
('Chocolate', 'Barra de chocolate con leche', 20, 35, 'Snacks'),
('Jugo Natural', 'Jugo natural de frutas 300ml', 12, 25, 'Bebidas'),
('Lápiz HB', 'Lápiz grafito HB', 5, 80, 'Útiles')
ON CONFLICT DO NOTHING;

-- Insert sample news
INSERT INTO news (title, content, author_id) VALUES
('Bienvenidos a AlternApp', 'La nueva plataforma de billetera digital del colegio ya está disponible. Pueden usar sus Alternativos Santarrosanos para comprar en la tienda escolar y realizar transferencias entre estudiantes.', 1),
('Nuevo horario de atención', 'La tienda escolar tendrá nuevo horario de atención a partir del lunes: 7:00 AM - 12:00 PM y 1:00 PM - 4:00 PM.', 1),
('Promoción especial', 'Durante esta semana, todos los útiles escolares tienen 10% de descuento. ¡Aprovecha esta oportunidad!', 2)
ON CONFLICT DO NOTHING;
