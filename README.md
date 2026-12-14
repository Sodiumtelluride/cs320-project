Project overview:

Our UMass dining website is meant to be an expanded functionality version of the official website. Keeping the main functionality of the official site, being able to look up at any posted date what any location has on its menu, whilst adding a search for users to find their favorite items, a map to locate the most convenient spots to dine, and a favoriting system that helps find the best location for each user, along with more personalization for the user. the project contains two main folders, one for backend and one for frontend. running npm install on both folders along with npm run dev will allow you to visit the website on http://localhost:3000.

Prerequisites to run:

node.js (v26 recommended) and npm

installation:

clone the repository and open the project folder.
run npm install in the frontend and backend folder

use the command "npm run dev" in both the backend and frontend folder

visit site at http://localhost:3000 once both are running.

create .env and .env.test in backend with these variables

```env
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_key
DATABASE_URL=your_database_url
SESSION_SECRET=your_session_secret
SUPABASE_SECRET_KEY=your_supabase_secret_key
```

run all non manual backend tests:
```bash
cd BackEnd
npx vitest run src --exclude "**/users.integration.test.ts"
```

run all non manual frontend tests
```bash
cd frontend
npx playwright install
npm run test:menus
npm run test:search
npx vitest run --config vitest.auth.config.mts
npm run test:e2e
```