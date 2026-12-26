# AlternApp - Digital School Wallet

## Overview

AlternApp is a digital wallet application designed for school environments, enabling students, teachers, and administrators to manage "Alternativos Santarrosanos" (school currency) securely and efficiently. The system features user management, transaction processing, a store for purchasing items, news management, and administrative controls.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Styling**: Tailwind CSS with shadcn/ui component library
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack Query (React Query) for server state
- **Build Tool**: Vite for fast development and optimized builds
- **PWA Support**: Progressive Web App capabilities for mobile-first experience

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **Language**: TypeScript with ES modules
- **Session Management**: Express sessions with PostgreSQL store
- **Authentication**: Session-based authentication with bcrypt password hashing
- **API Design**: RESTful API endpoints with JSON responses

### Data Storage Solutions
- **Database**: PostgreSQL with Drizzle ORM
- **Schema Management**: Drizzle Kit for migrations and schema management
- **Connection**: Uses @neondatabase/serverless for PostgreSQL connectivity
- **Offline Support**: LocalStorage-based offline data caching

## Key Components

### User Management System
- **User Types**: Students, teachers, and administrators with role-based access
- **Authentication**: Email/password login with session management
- **Profile Management**: Enrollment numbers, balances, and account status

### Transaction System
- **Digital Wallet**: Decimal-based balance tracking with PostgreSQL precision
- **Money Transfers**: Validated, atomic peer-to-peer transfers using enrollment numbers
- **Transaction History**: Complete audit trail of all financial activities
- **QR Code Integration**: Generated enrollment QR codes with camera scanning where supported
- **Checkout**: Cart purchases lock inventory and charge the wallet atomically

### Personal Finance
- **Budgets**: Monthly spending limits tracked by category
- **Savings Goals**: Goal deposits and withdrawals update wallet and goal balances in one transaction
- **Analytics**: Six-month spending charts and current-month category totals
- **Audit Log**: Financial and administrator actions are visible to administrators

### Store Management
- **Product Catalog**: Items with categories, pricing, stock management
- **Purchase System**: Shopping cart functionality with receipt generation
- **Inventory Tracking**: Real-time stock updates and availability
- **Receipt Codes**: Unique codes for item collection verification

### Administrative Features
- **User Management**: Assign roles, block/unblock accounts, and issue reasoned wallet credits
- **Financial Oversight**: Transaction monitoring and reporting
- **Content Management**: News and announcements system
- **System Configuration**: Exchange rates and system settings

### Offline Capabilities
- **Data Caching**: Limited, non-authoritative user data stored locally for display
- **Financial Safety**: Transfers and purchases require a live connection and are never queued
- **API Privacy**: Authenticated API responses are not cached by the service worker

## Data Flow

1. **User Authentication**: Session-based login stores user data in server sessions
2. **Balance Management**: All financial operations use decimal precision for accuracy
3. **Transaction Processing**: Atomic operations ensure data consistency
4. **Real-time Updates**: TanStack Query provides automatic data synchronization
5. **Offline Sync**: LocalStorage maintains critical data during connectivity issues

## External Dependencies

### Core Dependencies
- **Database**: PostgreSQL (configured via DATABASE_URL environment variable)
- **UI Components**: Radix UI primitives with shadcn/ui styling
- **Authentication**: bcryptjs for password hashing
- **Session Storage**: connect-pg-simple for PostgreSQL session store

### Development Dependencies
- **Build Tools**: Vite, esbuild for production builds
- **TypeScript**: Full type safety across frontend and backend
- **Code Quality**: ESLint configuration for consistent code style

## Deployment Strategy

### Production Build
- **Frontend**: Vite builds optimized static assets to `dist/public`
- **Backend**: esbuild bundles server code to `dist/index.js`
- **Database**: Drizzle migrations ensure schema consistency

### Environment Configuration
- **Development**: `npm run dev` runs both frontend and backend with hot reload
- **Production**: `npm run start` serves built application
- **Database**: `npm run db:migrate` applies versioned SQL migrations
- **Sessions**: `DATABASE_URL` and a strong `SESSION_SECRET` are required
- **Administrator**: Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` once for initial setup; self-registration cannot assign privileged roles

### Replit Integration
- **Autoscale Deployment**: Configured for Replit's autoscale deployment target
- **Port Configuration**: Backend serves on port 5000, proxied to port 80
- **PostgreSQL**: Uses Replit's PostgreSQL module for database services

## Changelog

```
Changelog:
- June 15, 2025. Initial setup and complete implementation
- Added secure administrator provisioning, role controls, and activity auditing
- Added category budgets, savings goals, and six-month financial analytics
- Added atomic transfers and multi-item checkout
```

## User Preferences

```
Preferred communication style: Simple, everyday language.
```