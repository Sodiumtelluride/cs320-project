# Project Overview:

Our UMass Dining website is meant to be an expanded functionality version of the official website. Keeping the main functionality of the official site, being able to look up at any posted date what any location has on its menu, whilst adding a search for users to find their favorite items, a map to locate the most convenient spots to dine, and a favoriting system that helps find the best location for each user, along with more personalization for the user. The project contains two main folders, one for backend and one for frontend. Running npm install on both folders along with npm run dev will allow you to visit the website on http://localhost:3000.

## Instructions to Run

Prerequisites: Node.js (v26 recommended) and npm

Clone the repository and open the project folder.

For the Frontend
```bash 
cd frontend
npm install
```

For the Backend
``` bash
cd BackEnd
npm install
```

In the Backend directory create .env with these variables

```env
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_key
DATABASE_URL=your_database_url
SESSION_SECRET=your_session_secret
SUPABASE_SECRET_KEY=your_supabase_secret_key
```

### To Run Use the Command:
```bash
npm run dev
```
In two seperate terminals, one in each directory 

Visit the website at http://localhost:3000 once both are running.


## Instructions to Run Tests

### Run all non integration backend tests:
```bash
cd BackEnd
npm ci
npx vitest run src --exclude "**/*.integration.test.ts"
```

### Run integration backend tests (using local Supabase instance):

Make sure you have Docker Desktop installed and running 
```bash
cd BackEnd
npm ci
npm run setup:test-db
npx supabase status 
```

### Create a .env.test file inside the BackEnd directory

```.env.test
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=local_publishable_or_anon_key
SUPABASE_SECRET_KEY=local_secret_or_service_role_key
```

Then 
```bash
npx vitest run integration.test.ts
npx supabase stop
```
*For further information on creating .env.test and running local Supabase tests access: [Backend Integration Guide](BackEnd/LOCAL_TESTING.md)*

### Run all automated frontend tests:
```bash
cd frontend
npm ci
npx playwright install chromium
npm run test:menus
npm run test:search
npx vitest run --config vitest.auth.config.mts
npm run test:e2e
```

*To watch the browser during testing: `npm run test:e2e:headed`*