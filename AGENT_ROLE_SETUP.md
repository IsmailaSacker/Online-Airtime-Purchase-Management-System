# Agent Role Setup Guide

## Database Migration

To add the Agent role to your system, you need to run the database migration:

### Option 1: Manual SQL Execution

1. Connect to your MySQL database
2. Run the SQL commands from `server/migrations/add-agent-role.sql`

```sql
-- Add agent role to users table
ALTER TABLE users ADD COLUMN is_agent BOOLEAN DEFAULT FALSE AFTER is_manager;

-- Update existing users to ensure they have proper default values
UPDATE users SET is_agent = FALSE WHERE is_agent IS NULL;

-- Create index for better performance when filtering by agent role
CREATE INDEX idx_users_roles ON users (is_admin, is_manager, is_agent);
```

### Option 2: Using MySQL Command Line

```bash
# Navigate to your project directory
cd "path/to/your/project/server"

# Run the migration
mysql -u your_username -p your_database_name < migrations/add-agent-role.sql
```

## Testing the Agent Role

### 1. Create an Agent User

1. Start your servers (backend and frontend)
2. Log in as an Admin
3. Go to Staff Management
4. Click "Add New Staff"
5. Fill in the details and check "Is Agent (Frontline Support)"
6. Save the user

### 2. Test Agent Permissions

- Agents can view customer accounts
- Agents can review customer usage history
- Agents cannot allocate time directly (Manager+ required)
- Agents cannot create/edit packages (Admin required)
- Agents cannot manage other staff accounts (Admin required)

### 3. Role Hierarchy

```
Admin (Full Access)
├── Manager (Customer & Package Management)
├── Agent (Customer Support Only)  ← NEW ROLE
└── Staff (Basic Access)
```

## Role Capabilities

### Agent Permissions (New)

- ✅ View customer accounts
- ✅ Review customer usage history
- ✅ Assist customers with account inquiries
- ❌ Allocate time to customers
- ❌ Create/edit packages
- ❌ Manage staff accounts

### Manager Permissions

- ✅ All Agent permissions
- ✅ Allocate time to customers
- ✅ View all packages
- ❌ Create/edit packages
- ❌ Manage staff accounts

### Admin Permissions

- ✅ All Manager permissions
- ✅ Create/edit packages
- ✅ Manage staff accounts
- ✅ Full system access

## Usage Notes

- Agents are designed for frontline customer support
- They can help customers with account inquiries and usage questions
- Time allocation and package management require higher privileges
- All role assignments are exclusive (a user can be Agent OR Manager OR Admin)
