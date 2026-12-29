# Bibliosaurus Reading Adventure

# BIBLIOSAURUS — COMPLETE FULL-STACK APPLICATION BUILD

Act as an expert full-stack software engineer, product designer, database architect, and educational technology developer.

Build **Bibliosaurus**, a complete, functional, polished digital reading application for children ages 8–13.

This is an instruction to BUILD THE ACTUAL APPLICATION, not to describe how to build it, generate a design proposal, or create a static prototype.

**Complete the entire MVP in this build.** Make implementation decisions independently. Do not ask questions, wait for approval, or stop after creating a homepage. Prioritize functional completeness, visual consistency, and reliable integrations.

## 1. PRODUCT CONCEPT

Bibliosaurus is an interactive digital library that encourages children to develop consistent reading habits through personalized book discovery, gamification, and a dinosaur reading companion named Lex.

Its central philosophy is that simply providing access to books does not necessarily encourage children to read. Bibliosaurus makes reading an engaging, rewarding experience.

Three core principles:

- Passion-driven learning.
- A curated collection of books for children.
- Gamification that encourages sustained reading.

**Mascot:** Lex, a friendly dinosaur who accompanies users throughout their reading journey.

## 2. TECHNOLOGY AND ARCHITECTURE

Use the following stack:

- React + TypeScript + Vite.
- Tailwind CSS for styling.
- Supabase for authentication, PostgreSQL database, and persistent user data.
- Gutendex REST API for Project Gutenberg book discovery and metadata.
- Lucide icons for interface elements.
- A modular component architecture.

Use Supabase's supported integration if available. Otherwise, provide a clean environment-variable configuration and clear setup instructions.

Requirements:

- All application features must be connected to real application logic.
- Persist user information and progress across sessions.
- Implement database security using Supabase Row Level Security.
- Validate rewards and progression server-side wherever possible.
- Never expose secret credentials in frontend code.
- Implement loading states, error handling, empty states, and responsive layouts.
- Avoid unnecessary dependencies and overly complicated architecture.

If external credentials are unavailable, implement the integration completely and provide a clearly labeled demo mode. Do not pretend that an unconnected service is functional.

## 3. VISUAL DESIGN

Create a distinctive, professionally designed prehistoric exploration theme.

Design language:

- Warm cream backgrounds.
- Forest green as the primary brand color.
- Muted sage, earthy orange, fossil beige, and occasional brighter accents.
- Rounded cards and soft shadows.
- Subtle animations and transitions.
- Friendly, highly readable typography.
- Original dinosaur illustrations and cohesive visual storytelling.

Lex should have a consistent visual identity and appear throughout the application.

Avoid generic SaaS dashboards, excessive gradients, childish clutter, and conventional school-website aesthetics.

The finished product should resemble a professionally designed children's reading platform with the polish of a commercial consumer application.

Use a responsive sidebar on desktop and an intuitive mobile navigation system.

## 4. APPLICATION PAGES

Implement all of the following pages and connect them through working navigation.

### A. Dashboard

The first page users see after signing in.

Include:

- Personalized welcome message.
- Lex with a contextual greeting.
- Current dinosaur and level.
- Dino Egg and Fossil Energy balances.
- Reading streak.
- Reading progress.
- Recently opened books.
- Currently reading section.
- Suggested books.
- Reading achievements.
- A prominent Continue Reading button.

Make the dashboard visually engaging without overwhelming the user.

### B. Digital Library

This is one of the application's most important features.

Integrate the actual Gutendex API:

Base endpoint:
https://gutendex.com/books

Documentation:
https://gutendex.com/

Implement:

- Search by book title, author, and relevant keywords.
- Browse popular books.
- Browse by subject and topic.
- Filter by language.
- Sort by popularity.
- Pagination using the API's next-page URL.
- Book cover images when available.
- Author, title, subjects, language, and download information.
- Individual book-detail pages.

Use actual Gutendex results, not hardcoded book collections.

Use the available book formats to identify readable ebook URLs. Prefer HTML or plain-text formats that can be displayed in the application.

Handle missing covers, missing authors, unsupported formats, and unavailable books gracefully.

Cache frequently requested metadata when appropriate.

Display a clear copyright/public-domain notice. Do not assume that every Project Gutenberg book is public domain in every jurisdiction.

### C. Reading Interface

Build an actual ebook reading experience.

Users must be able to:

- Open supported ebooks within Bibliosaurus.
- Read using a clean, distraction-free interface.
- Adjust font size.
- Adjust reading width and line spacing.
- Switch between light and dark reading themes.
- Bookmark their position.
- Resume reading from their previous position.
- Navigate between available sections or pages where supported.
- Exit back to their library.

Track:

- Book currently being read.
- Reading progress.
- Last reading position.
- Reading sessions.
- Completed books.

Use real ebook content from the available Gutendex formats. Do not substitute book descriptions for the actual reading experience.

### D. My Library

Create a personal bookshelf with:

- Currently reading.
- Want to read.
- Completed books.
- Bookmarks and saved books.

Allow users to add and remove books from their personal library.

### E. Dinosaur World

This is Bibliosaurus's main gamification feature.

Create a visually appealing dinosaur world where users can see their dinosaur companion and progression.

**Dino Eggs**

- Award Dino Eggs for legitimate reading milestones.
- Display the balance and transaction history.
- Give users visual feedback when they earn rewards.

**Fossil Energy**

- Allow users to convert Dino Eggs into Fossil Energy through a clearly defined conversion system.
- Display the energy balance.
- Use Fossil Energy to unlock dinosaur growth and customization.

**Dinosaur growth**

- Create a progression system with multiple growth stages.
- Reading milestones contribute to dinosaur development.
- Display experience, levels, and progression requirements.
- Animate growth and reward achievements.

**Collectibles**

- Allow users to unlock different dinosaur species and skins.
- Include a collection interface.
- Distinguish unlocked and locked collectibles.
- Provide a way to equip owned cosmetics.

Create at least three distinct original dinosaur species, each with its own name, appearance, and description.

The progression system must be implemented with actual persistent data, not just visual counters.

### F. Lex — Reading Companion

Lex is the application's recognizable personality.

Include:

- Contextual greetings.
- Reading encouragement.
- Book recommendations.
- Reading milestone celebrations.
- Vocabulary assistance.
- Short comprehension quizzes.

Vocabulary assistance should allow users to select or enter a word and receive a child-friendly definition and example sentence.

Use a lightweight dictionary/API integration if practical. Otherwise, implement a functional dictionary lookup with a clearly documented service configuration.

Do not make Lex dependent on an expensive paid AI API.

### G. Achievements

Create achievements for:

- Completing a first book.
- Reading multiple days in a row.
- Exploring different genres.
- Reaching reading milestones.
- Completing reading challenges.

Display earned and locked achievements.

### H. Settings and Profile

Allow users to:

- View their profile.
- Change their display name.
- Select their preferred language.
- View reading statistics.
- Manage their personal library.
- Log out.

Do not require children to provide unnecessary personal information.

## 5. GAMIFICATION RULES

Implement a consistent reward economy.

Use these initial suggested rules:

- Completing a verified reading session: earn Dino Eggs based on reading activity.
- Completing a book: receive a larger reward.
- Maintaining a reading streak: receive milestone bonuses.
- Completing challenges: receive additional rewards.
- Converting Dino Eggs into Fossil Energy: use a defined exchange rate.

Create a centralized reward configuration so these values can be changed later without modifying multiple components.

IMPORTANT:

- Do not award unlimited rewards simply because a user repeatedly clicks a button.
- Prevent duplicate rewards for the same completed activity.
- Validate reward transactions through trusted backend logic.
- Store reward transaction history.
- Make reward rules transparent to users.

Reading verification is an MVP-level approximation, not proof that a child has understood every word. Track reading sessions and progress honestly, and do not claim that simply opening a book constitutes verified reading.

## 6. DATABASE DESIGN

Create a properly structured Supabase database.

Include tables for:

- profiles
- user_books
- reading_sessions
- reading_progress
- reward_transactions
- dinosaur_inventory
- user_dinosaurs
- achievements
- user_achievements
- reading_streaks
- bookmarks

Use appropriate primary keys, foreign keys, indexes, and timestamps.

Requirements:

- Each user's records must be private to that user.
- Enable Row Level Security.
- Implement appropriate policies.
- Prevent unauthorized changes to reward balances and inventory.
- Handle authentication and database errors gracefully.

Provide SQL migrations or setup scripts for the database schema and security policies.

## 7. CHILD SAFETY AND PRIVACY

Bibliosaurus serves children, including children under 13.

Build with privacy by design:

- Collect only information necessary for the reading experience.
- Do not implement public chat, direct messaging, or social networking.
- Do not create public user profiles.
- Do not include behavioral advertising.
- Do not share children's personal data with third parties for advertising.
- Avoid unnecessary analytics and tracking.
- Design authentication and parental-consent workflows with applicable COPPA requirements in mind.
- Do not claim legal compliance merely because privacy features have been implemented.

Do not request children's full names, home addresses, phone numbers, or other unnecessary identifying information.

## 8. USER EXPERIENCE

Create an intuitive navigation system with:

- Dashboard
- Explore Library
- My Library
- Read
- Dinosaur World
- Achievements
- Profile / Settings

All navigation elements must work.

Every major feature must have a functional user interaction.

Use realistic empty states and helpful instructions for new users.

Include a welcoming first-time experience that introduces Lex, explains Dino Eggs and Fossil Energy, and helps users discover their first book.

## 9. PERFORMANCE AND QUALITY

The application must:

- Load quickly.
- Work on desktop, tablet, and mobile.
- Handle API errors and missing data.
- Avoid unnecessary API requests.
- Use reusable components.
- Maintain consistent typography, spacing, and colors.
- Avoid broken links and nonfunctional buttons.
- Persist important user data.
- Support pagination and loading states.
- Use appropriate semantic HTML and accessible controls.

## 10. FINAL BUILD INSTRUCTIONS

Build the entire application now.

Follow this order internally, but complete all stages before finishing:

1. Establish the project architecture and design system.
2. Build all application pages and navigation.
3. Implement Gutendex API integration and real book discovery.
4. Implement the ebook reading experience.
5. Implement Supabase authentication and database integration.
6. Implement persistent gamification and reward logic.
7. Implement Lex and dinosaur customization.
8. Connect all features and test the application.

Do not stop after step one or deliver a frontend-only mockup.

After implementation:

- Install all necessary dependencies.
- Run the application.
- Resolve TypeScript errors, build errors, and runtime errors.
- Test the major navigation paths and API integration.
- Verify that database operations are correctly structured.
- Identify any features that require external credentials or configuration.

**DELIVERABLE:** A complete, visually polished, functional Bibliosaurus MVP that can be previewed in Bolt.new and subsequently deployed and developed further.

Prioritize a cohesive, working application over unnecessary complexity. Make all reasonable decisions independently and use your best judgment to complete the build in this single generation.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c08a3902-cbec-4704-b1b8-90246d307982).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
