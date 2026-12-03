# نقشه اجرایی و پرامپت‌های پروژه وب‌سایت حقوقی
## Astro + React Admin + Supabase + Netlify + Mux + GitHub

---

# دستورالعمل مشترک تمام فازها

این دستورالعمل در تمام مراحل پروژه معتبر است:

You are working on an existing production-oriented Astro project.

The technology architecture is fixed:

- Astro is the primary frontend framework.
- TypeScript strict mode.
- Tailwind CSS.
- React is allowed only for the custom interactive admin dashboard and isolated interactive components.
- Supabase is used for PostgreSQL, authentication, and storage.
- Netlify is used for hosting and serverless functions.
- Mux is used for video uploads and streaming.
- GitHub is the source code repository.
- GSAP is used for advanced animations.

CRITICAL RULES:

1. Never convert Astro into React SPA or Next.js.
2. Never replace the existing project architecture without a technical reason and explicit approval.
3. Never introduce a VPS, Docker server, or self-hosted database.
4. Never use Directus, WordPress, or another external CMS.
5. The admin panel must be custom-built and connected to real Supabase data.
6. Never use localStorage as a substitute for the database.
7. Never expose secret API keys in frontend code.
8. All protected database tables must use Row Level Security.
9. Public pages must display only published and approved content.
10. Demo content must be clearly identified and must not make false claims about real lawyers.
11. Every phase must end with actual testing and a report of incomplete work.
12. Never claim an external integration works until it has been configured and tested.

Use the following references for technical decisions:

- https://docs.astro.build/
- https://supabase.com/docs
- https://docs.netlify.com/
- https://www.mux.com/docs
- https://aistudio.google.com/

Use current stable compatible dependencies. Verify current official documentation before selecting an API or package.

Never invent API methods or dependency behavior.

---

# PHASE 1 — Repository Audit and Architecture

## Objective

Inspect the existing GitHub repository and prepare the project for development without destructive changes.

## Prompt

You are a senior software architect.

We are beginning Phase 1 of a Persian law firm website project.

The project must use the following architecture:

- Astro
- TypeScript
- Tailwind CSS
- React for the custom admin interface only
- Supabase
- Netlify
- Mux
- GitHub

Your first task is to inspect the complete existing repository.

DO NOT start building the entire website yet.

### Tasks

1. Inspect package.json.
2. Inspect Astro configuration.
3. Inspect TypeScript configuration.
4. Inspect existing folders and files.
5. Inspect current pages and layouts.
6. Inspect installed dependencies.
7. Inspect existing components.
8. Identify outdated packages.
9. Identify conflicting dependencies.
10. Inspect current build configuration.
11. Identify whether the current project can build successfully.

### Architecture audit

Determine the best structure for:

- Public Astro pages.
- React-based admin dashboard.
- Supabase database integration.
- Supabase authentication.
- Supabase Storage.
- Netlify Functions.
- Mux upload integration.
- GSAP animations.

### Important

The project must remain Astro.

Google AI Studio may prefer React for new applications, but this repository must preserve Astro as its main framework.

Use React only where it provides an actual benefit.

### Expected output

Create:

- docs/architecture.md
- docs/project-audit.md
- docs/development-roadmap.md

The architecture document must explain:

- Application structure.
- Data flow.
- Hosting architecture.
- CMS architecture.
- Authentication.
- Security boundaries.
- Content publishing.
- Video workflow.

### Restrictions

Do not implement the entire website.
Do not install unnecessary packages.
Do not delete existing working functionality.
Do not generate fake third-party integration configurations.

### Completion criteria

Report:

1. Existing project structure.
2. Problems found.
3. Recommended fixes.
4. Required dependencies.
5. Proposed directory structure.
6. Exact next implementation steps.

Run the existing Astro checks and production build if available.

Wait for the next implementation instruction after completing this phase.

---

# PHASE 2 — Design System and Astro Foundation

## Objective

Build the professional visual foundation of the website.

## Prompt

Implement Phase 2.

Create a premium Persian RTL design system for a professional law firm website.

Design inspiration:

https://www.quastels.com/
https://sidweberlaw.com/

Study the information architecture and visual presentation of these references.

Do not copy their exact designs, logos, images, or proprietary content.

### Brand direction

Create an elegant and trustworthy visual identity.

Suggested colors:

- Deep forest green.
- Midnight navy.
- Warm ivory.
- Muted bronze.
- Restrained gold accents.
- Neutral charcoal.

Use large editorial typography, spacious layouts, refined borders, professional images, and subtle interactions.

### Persian requirements

- Set HTML lang="fa".
- Set HTML dir="rtl".
- Use a high-quality Persian font.
- Correct RTL navigation.
- Correct text alignment.
- Correct form alignment.
- Correct spacing.
- Correct icon positioning.
- Support Persian and English mixed content.
- Support mobile, tablet, and desktop.

### Main design tokens

Create centralized design tokens for:

- Primary colors.
- Secondary colors.
- Backgrounds.
- Typography.
- Font sizes.
- Spacing.
- Border radii.
- Shadows.
- Breakpoints.
- Animation timing.

Do not hardcode the same colors in many unrelated files.

### Create reusable Astro components

- SiteHeader
- DesktopNavigation
- MobileNavigation
- MegaMenu
- SiteFooter
- PrimaryButton
- SecondaryButton
- SectionHeading
- Container
- Breadcrumbs
- ArticleCard
- BlogCard
- VideoCard
- LawyerCard
- PracticeAreaCard
- CTASection
- FAQAccordion

### Header requirements

Create a premium navigation menu.

Main items:

- صفحه اصلی
- درباره ما
- حوزه‌های تخصصی
- وکلا
- مقالات
- وبلاگ
- ویدئوهای آموزشی
- تماس با ما

Include a prominent consultation CTA.

The mobile navigation must be usable with touch and keyboard.

### Footer requirements

Include:

- Firm introduction.
- Contact information.
- Navigation links.
- Practice areas.
- Social networks.
- Legal disclaimer.
- Privacy policy.
- Copyright.

Use clearly identified placeholder information.

### Important

Use Astro components for static content.

Do not add React to every component.

Do not implement database integration in this phase.

### Completion criteria

- Responsive design.
- Persian RTL.
- Reusable components.
- Consistent design tokens.
- Working navigation.
- Working mobile menu.
- No broken routes.
- Successful production build.

Document the components and design system.

---

# PHASE 3 — Complete Public Website

## Objective

Build all public website pages and sections using demo data.

## Prompt

Implement Phase 3.

Build the complete public-facing Persian law firm website.

Use the existing Astro design system and components.

Do not redesign the entire design system without a reason.

### 1. Homepage

Build these sections in order:

1. Premium hero section.
2. Large Persian headline.
3. Introductory description.
4. Main consultation CTA.
5. Secondary CTA.
6. Firm introduction.
7. Practice areas grid.
8. Why choose this firm.
9. Lawyer and team introduction.
10. Verified qualification indicators.
11. Legal service process timeline.
12. Featured legal articles.
13. Latest blog posts.
14. Educational video section.
15. Approved testimonial section.
16. FAQ.
17. Final consultation CTA.
18. Footer.

### 2. About page

Create:

- Firm introduction.
- History and mission.
- Values.
- Professional approach.
- Lawyer profiles.
- Team section.
- Education and qualifications.
- Professional memberships.

### 3. Practice areas

Create a main page listing all practice areas.

Create individual detail pages.

Every detail page must have:

- Title.
- Short description.
- Full introduction.
- Matters handled.
- Services.
- Process.
- Related lawyers.
- Related articles.
- Related videos.
- FAQs.
- Consultation CTA.

### 4. Lawyer profiles

Create a lawyer directory and individual profile pages.

Support:

- Portrait.
- Full name.
- Role.
- Biography.
- Areas of practice.
- Education.
- Experience.
- Professional memberships.
- Contact information.

### 5. Legal articles

Create:

- Article directory.
- Category filters.
- Search interface.
- Article detail pages.
- Author information.
- Dates.
- Reading time.
- Table of contents.
- Related articles.

### 6. Blog and news

Build a separate blog directory and blog detail pages.

### 7. Educational videos

Build:

- Video directory.
- Featured video.
- Categories.
- Video cards.
- Individual video detail pages.
- Video description.
- Related videos.

For now, use a video placeholder component.

Do not implement Mux yet.

### 8. Additional pages

Create:

- FAQs.
- Contact.
- Consultation.
- Offices.
- Testimonials.
- Case studies.
- Privacy policy.
- Legal disclaimer.
- Terms of use.

### Demo content

All demo content must be fictional and clearly identified.

Never invent verified legal credentials, case results, awards, licenses, or client testimonials.

Use neutral placeholder content where facts have not been provided.

### Important technical requirements

- Build reusable page templates.
- Do not duplicate layouts.
- Use semantic HTML.
- Use SEO-friendly URL patterns.
- Make all pages responsive.
- Avoid excessive JavaScript.
- Keep Astro architecture.

Use local typed demo data temporarily.

Structure data so it can later be replaced with Supabase without rewriting page components.

### Completion criteria

Every public page must exist and render correctly.

No dead navigation links.

No broken images.

No missing mobile layouts.

Successful production build.

---

# PHASE 4 — Supabase Database and Security Foundation

## Objective

Create the real backend and database for the custom CMS.

## Prompt

Implement Phase 4.

We are using Supabase as managed infrastructure for our custom CMS.

Do not use Directus or another CMS.

### First

Inspect the latest official Supabase documentation.

Use modern Supabase API keys:

- Publishable key for browser clients.
- Secret key for protected server-side operations only.

Do not introduce legacy key names unless a documented compatibility requirement exists.

Official references:

https://supabase.com/docs/guides/getting-started/api-keys
https://supabase.com/docs/guides/database/row-level-security

### Create database migrations

Create migrations under:

supabase/migrations/

Required tables:

1. profiles
2. site_settings
3. pages
4. practice_areas
5. lawyers
6. legal_articles
7. blog_posts
8. educational_videos
9. categories
10. tags
11. article_tags
12. blog_tags
13. faqs
14. testimonials
15. case_studies
16. offices
17. consultation_requests
18. comments
19. activity_logs
20. media_metadata

### Database design

Use:

- UUID primary keys.
- Foreign keys.
- Timestamps.
- Unique slugs.
- Proper indexes.
- Publication status.
- Author relationships.
- Many-to-many relationships where appropriate.
- JSONB for structured rich-text documents.

Do not create a single giant JSON document for the entire website.

### Content statuses

Use:

- draft
- in_review
- published
- archived

Add is_demo boolean fields to content where appropriate.

### Relationship design

Examples:

- Articles can have multiple categories and tags.
- Lawyers can belong to several practice areas.
- Videos can reference related articles.
- Practice areas can reference lawyers.
- Pages can reference reusable sections.

### Authentication

Use Supabase Auth.

Disable public user registration for the administrative system.

Support administrator-created or invited users.

Create profiles associated with auth.users.

Roles:

- admin
- editor
- lawyer
- reviewer

Never allow users to assign themselves administrative privileges.

Use a safe, non-recursive role-checking strategy for RLS policies.

Do not trust user_metadata as a source of authorization roles.

### Row Level Security

Enable RLS on every sensitive table.

Create explicit policies for:

- Anonymous visitors.
- Authenticated visitors.
- Administrators.
- Editors.
- Lawyers.
- Reviewers.

Public visitors must only access content that is published and approved.

No visitor may read:

- Draft content.
- Private consultation requests.
- Internal notes.
- Activity logs.
- Private user information.

Use secure public views or carefully restricted policies for publicly readable content.

### Storage

Create:

- public-media
- private-documents

Configure appropriate Storage access policies.

Public images may be read publicly.

Only authorized users can upload, update, and delete media.

Private documents must never be publicly accessible.

### Create documentation

- docs/database-schema.md
- docs/rls-security.md
- docs/supabase-setup.md

### Testing

Test RLS using different user roles.

Prove that unauthorized users cannot access private tables.

Run migrations against the intended Supabase development project only.

Never run destructive migrations against production without approval.

### Important

Do not put real API keys into source files.

Create .env.example with placeholder values.

Expected variables:

PUBLIC_SUPABASE_URL=
PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=

SUPABASE_SECRET_KEY must remain server-side.

Do not proceed until the schema and permissions have been reviewed.

---

# PHASE 5 — Admin Authentication and Dashboard Shell

## Objective

Build the real Persian admin panel.

## Prompt

Implement Phase 5.

Build a complete custom administration dashboard at:

/admin

The dashboard must be built using React components integrated into the existing Astro project.

Do not convert the public website into React.

Use Supabase Auth for login and Supabase PostgreSQL for user profiles and roles.

### Login screen

Create a premium Persian RTL login screen.

Features:

- Email.
- Password.
- Show/hide password.
- Remember session using Supabase Auth.
- Validation.
- Loading state.
- Error messages in Persian.
- Forgot password.
- Logout.

Do not add public registration.

### Dashboard layout

Create:

- Sidebar.
- Header.
- Main content area.
- Breadcrumbs.
- User profile dropdown.
- Notification area.
- Responsive mobile sidebar.

### Sidebar sections

1. داشبورد
2. مقالات حقوقی
3. وبلاگ
4. ویدئوهای آموزشی
5. حوزه‌های تخصصی
6. وکلا
7. دسته‌بندی‌ها
8. برچسب‌ها
9. نظرات
10. درخواست‌های مشاوره
11. صفحات سایت
12. رسانه‌ها
13. کاربران
14. تنظیمات

### Dashboard overview

Use real Supabase data.

Show:

- Published articles.
- Draft articles.
- Blog posts.
- Published videos.
- Pending reviews.
- Consultation requests.
- Latest activities.

Do not use hardcoded statistics.

### Role-based behavior

Admin:
- Complete access.

Editor:
- Content management.

Lawyer:
- Access to allowed content and assigned tasks.

Reviewer:
- Review and approve content.

Do not rely only on hiding navigation items.

Every protected operation must also be authorized by Supabase RLS or secure backend logic.

### Routing

Keep admin routing compatible with the Astro deployment.

Prefer an Astro /admin entry route mounting the React dashboard.

Internal dashboard views may use tabs, query parameters, or a client-side router with explicitly configured fallback behavior.

### Security

- Protect the dashboard after login.
- Handle expired sessions.
- Prevent unauthorized role access.
- Do not expose secret keys.
- Do not allow direct unauthenticated access to private data.
- Add noindex to administrative pages.

### Completion criteria

Working login and logout.

Real authenticated user profile.

Role-specific navigation.

Protected dashboard.

Responsive layout.

No fake data persistence.

---

# PHASE 6 — Complete Custom CMS and Content Editors

## Objective

Implement all CRUD operations and make the panel usable by a non-technical lawyer.

## Prompt

Implement Phase 6.

Turn the dashboard into a fully working content management system.

All data must be saved in Supabase.

Do not use localStorage or static arrays as the actual database.

### Build a reusable CRUD system

Create reusable components for:

- Data table.
- Search.
- Filtering.
- Pagination.
- Status badges.
- Create forms.
- Edit forms.
- Delete confirmation.
- Empty states.
- Loading states.
- Notifications.

### Article management

Implement:

- Article listing.
- Create article.
- Edit article.
- Draft.
- Submit for review.
- Approve.
- Publish.
- Archive.
- Delete.
- Search.
- Filters.
- Categories.
- Tags.
- Author.
- Cover image.
- SEO fields.
- Preview.

### Rich text editor

Use a maintained editor such as Tiptap.

Support:

- Persian RTL.
- Headings.
- Paragraphs.
- Bold.
- Italic.
- Underline.
- Lists.
- Links.
- Images.
- Tables.
- Quotes.
- Undo and redo.
- Text alignment.

Persist the editor document as structured JSON.

Safely render the stored content on public pages.

Do not render unsanitized arbitrary HTML.

### Blog management

Build full CRUD for:

- Blog posts.
- Categories.
- Tags.
- Authors.
- Cover images.
- Excerpts.
- Publication dates.
- SEO metadata.

### Practice area management

Create and edit:

- Title.
- Slug.
- Description.
- Detailed content.
- Image.
- Associated lawyers.
- Related articles.
- FAQs.
- SEO.

### Lawyer management

Implement:

- Profile creation.
- Editing.
- Profile photos.
- Biography.
- Education.
- Practice areas.
- Verified credentials.
- Publication settings.

### FAQ management

Allow authorized users to create, edit, publish, reorder, and archive FAQs.

### Testimonial moderation

All testimonials must be reviewed before publication.

### Pages and settings

Allow administrators to manage:

- About page.
- Contact page.
- Footer.
- Navigation.
- Logo.
- Contact information.
- Social networks.
- Legal disclaimer.

### Media manager

Implement Supabase Storage integration.

Features:

- Image upload.
- Image selection.
- Preview.
- File metadata.
- Delete with permission checks.
- Upload progress.
- Validation of file types and sizes.

### Persian administrator experience

Write all interface labels and instructions in Persian.

The panel must be usable by someone who does not understand programming.

### Testing

Test every create, read, update, and delete operation against the real development database.

Verify authorization for each role.

---

# PHASE 7 — Connect Astro to Supabase and Automated Publishing

## Objective

Replace the temporary demo data source with real database content.

## Prompt

Implement Phase 7.

Connect the public Astro website to Supabase.

Keep all public pages statically generated unless a genuine technical requirement needs SSR.

Official references:

https://docs.astro.build/
https://supabase.com/docs/

### Public content fetching

Implement typed data access functions.

Create separate repositories or functions for:

- getPublishedArticles
- getArticleBySlug
- getPublishedBlogPosts
- getBlogPostBySlug
- getPublishedVideos
- getPublishedPracticeAreas
- getLawyers
- getFAQs
- getSiteSettings
- getCategories

Use only published public data.

Use the Supabase Publishable key and restrictive RLS-protected public reads.

Do not use a secret key during ordinary public data fetching.

### Static route generation

Implement static route generation for:

- /articles/[slug]
- /blog/[slug]
- /videos/[slug]
- /practice-areas/[slug]
- /lawyers/[slug]

Ensure that draft content does not generate public pages.

### Demo content

Use demo seed data only in development or staging.

Never automatically add demo records into production.

### Publishing workflow

Implement a protected publication endpoint.

The workflow:

1. Authorized administrator clicks Publish.
2. Backend validates the Supabase JWT.
3. Backend checks the user's authorization.
4. Content publication state is updated.
5. A secure Netlify Build Hook request is triggered.
6. Astro fetches published content.
7. Netlify rebuilds and deploys the site.

Create a Netlify Function for this operation.

Do not expose NETLIFY_BUILD_HOOK to the browser.

Do not trigger builds for draft autosaves.

Use appropriate duplicate build protection.

### Content preview

Implement secure preview inside the authenticated admin dashboard.

Drafts must not be published through public static pages.

### Important build configuration

The public site should use published content from Supabase at build time.

The publishable key may be exposed where necessary, but it must always be paired with correctly configured RLS.

Never expose SUPABASE_SECRET_KEY.

### Verification

Verify that:

- New published articles appear on the website after a successful build.
- Updated published content is reflected after deployment.
- Archived content is removed from public pages after rebuilding.
- Draft content never appears publicly.
- Unauthorized users cannot publish content.
- Netlify Build Hook is not exposed in client code.

Document the exact manual steps needed in the Netlify dashboard.

---

# PHASE 8 — Mux Video Upload and Streaming

## Objective

Build a real professional video management and streaming system.

## Prompt

Implement Phase 8.

Integrate Mux into the custom admin dashboard and public Astro website.

Official references:

https://www.mux.com/docs/guides/upload-files-directly
https://www.mux.com/docs/core/verify-webhook-signatures

### Admin video interface

Create a professional Persian RTL video upload interface.

Fields:

- Video title.
- Description.
- Category.
- Speaker.
- Cover image.
- Related articles.
- Publication status.
- SEO title.
- SEO description.

### Upload process

1. Admin selects video.
2. Frontend requests a secure upload URL.
3. Netlify Function verifies user JWT and permissions.
4. Function creates Mux Direct Upload.
5. Function returns upload URL.
6. Browser uploads directly to Mux.
7. Interface displays upload progress.
8. Mux processes video.
9. Mux sends webhook.
10. Server verifies webhook signature.
11. Database record is updated.
12. Admin can publish once processing succeeds.

### Security

- Keep Mux credentials on the server.
- Never send video files through Netlify Functions.
- Verify signatures using the raw request body.
- Implement idempotency.
- Handle failed uploads.
- Handle failed processing.
- Prevent unauthorized deletion.
- Store Mux asset ID and playback ID.

### Public video library

Use Mux Player.

Implement:

- Featured videos.
- Video listing.
- Individual video pages.
- Responsive playback.
- Video thumbnails.
- Categories.
- Related videos.
- Related articles.

### Testing

Verify:
- Upload authorization.
- Upload progress.
- Processing events.
- Webhook validation.
- Database update.
- Video playback.
- Published video visibility.
- Draft video privacy.

Document all Mux dashboard configuration.

---

# PHASE 9 — Consultation Forms and Visitor Interactions

## Objective

Complete the communication system between website visitors and the law firm.

## Prompt

Implement Phase 9.

Build the complete consultation and communication system.

### Consultation form

Persian RTL form fields:

- Full name.
- Phone number.
- Email (optional where appropriate).
- General category of legal matter.
- Preferred contact method.
- Short general description.
- Privacy consent.

Do not request sensitive confidential case documents or detailed personal legal information through the ordinary public form.

### Backend

Implement:

netlify/functions/submit-consultation.ts

Requirements:

- Validate all fields.
- Normalize phone numbers.
- Add rate limiting.
- Integrate Cloudflare Turnstile where configured.
- Store requests securely.
- Return a Persian success message.
- Do not expose internal database credentials.
- Do not reveal private submission data.

### Admin interface

Create a consultation requests module.

Features:

- Request listing.
- Search.
- Filter.
- Submission date.
- Status.
- Assignment.
- Internal notes.
- Archive.

Statuses:

- new
- reviewing
- contacted
- completed
- archived

Internal notes must never be public.

### Comments

Comments are optional and disabled by default.

If enabled:

- Public users can submit comments.
- Comments start in pending status.
- Admins or reviewers approve or reject them.
- No automatic publication.

### Testimonials

Only approved and verified testimonials with appropriate consent may be published.

### Testing

Test:
- Validation.
- Spam prevention.
- Successful submission.
- Error handling.
- Database persistence.
- Admin access.
- Unauthorized access.
- Privacy boundaries.

---

# PHASE 10 — Animations, SEO, Performance and Accessibility

## Objective

Polish the entire website to a premium production standard.

## Prompt

Implement Phase 10.

Improve the completed public website without changing its established design identity.

### Animation system

Use:

- GSAP.
- GSAP ScrollTrigger.
- CSS transitions.
- Astro View Transitions where appropriate.

Implement:

1. Hero split text reveal.
2. Subtle parallax layers.
3. Scroll-triggered fade-up.
4. Card hover interactions.
5. Lawyer portrait reveal.
6. Featured image reveal.
7. Subtle process timeline animation.
8. Mobile navigation transitions.
9. Page transitions.
10. Form interaction micro-animations.

Animations must feel professional, restrained, and elegant.

Respect prefers-reduced-motion.

### SEO

Implement:

- Unique title metadata.
- Meta descriptions.
- Canonical URLs.
- Open Graph.
- Sitemap.
- robots.txt.
- Article structured data.
- LegalService structured data when appropriate.
- Organization schema.
- Person schema for verified profiles.
- Breadcrumbs.
- Internal linking.
- Clean URL structure.

### Persian SEO

Support:
- Persian titles.
- Persian descriptions.
- Correct language metadata.
- Appropriate Persian date presentation.
- Search-friendly URLs.
- Correct mixed Persian and English typography.

### Performance

Optimize:
- Images.
- Font loading.
- JavaScript.
- CSS.
- Lazy loading.
- Layout shifts.
- Third-party integrations.
- Video embedding.

Avoid loading video players before needed.

### Accessibility

Verify:
- Color contrast.
- Keyboard navigation.
- Form labels.
- Focus states.
- Semantic HTML.
- Screen reader support.
- Reduced motion.

### Important

Do not make unverified legal claims.

Do not create fabricated professional qualifications or testimonials.

### Completion

Provide measured performance and accessibility findings.

Fix actual issues, not merely report theoretical improvements.

---

# PHASE 11 — Final Testing, Netlify Deployment and Handover

## Objective

Prepare the entire project for production.

## Prompt

Implement Phase 11.

Perform a full production-readiness review.

Do not redesign the website at this stage unless a genuine defect requires it.

### 1. GitHub

Verify:

- Repository structure.
- Main branch.
- Commit history.
- .gitignore.
- No committed secrets.
- README.
- Build configuration.

Do not push directly to main without explicit approval.

### 2. Netlify

Prepare:

- GitHub repository integration.
- Production branch.
- Build command.
- Publish directory.
- Functions directory.
- Environment variables.
- Deploy previews.
- Build Hook.
- Domain configuration instructions.
- HTTPS.

Expected configuration:

Build command:
npm run build

Publish directory:
dist

Functions directory:
netlify/functions

Use the correct current Node.js runtime and package manager.

Do not add an Astro Netlify adapter unless the project requires Astro SSR or a supported Netlify adapter feature.

Netlify Functions can be configured independently.

### 3. Environment variables

Document all required values.

Public variables:

PUBLIC_SUPABASE_URL=
PUBLIC_SUPABASE_PUBLISHABLE_KEY=
PUBLIC_TURNSTILE_SITE_KEY=

Server-only variables:

SUPABASE_SECRET_KEY=
MUX_TOKEN_ID=
MUX_TOKEN_SECRET=
MUX_WEBHOOK_SECRET=
NETLIFY_BUILD_HOOK=
TURNSTILE_SECRET_KEY=

Do not include real values in documentation.

### 4. Security audit

Verify:
- Supabase RLS.
- Supabase Storage policies.
- Authentication.
- Admin role enforcement.
- Mux signatures.
- Netlify secrets.
- Form validation.
- Private consultation data.
- Protected media.
- Demo-content protection.

### 5. Production tests

Run:

npm install

npm run check

npm run build

Run all available automated tests.

Test all public routes.

Test mobile and desktop.

Test admin login.

Test each user role.

Test CRUD operations.

Test publishing.

Test Netlify deployment.

Test video upload and playback.

Test consultation form.

Test SEO.

Test all important links.

### 6. Staging and production

Keep demo mode enabled on staging.

Set appropriate noindex directives on staging and preview deployments.

Do not publish fictional professional information on the official production domain.

Ensure production environment variables are separate from staging variables.

### 7. Documentation

Create:

docs/architecture.md
docs/database-schema.md
docs/rls-security.md
docs/deployment.md
docs/mux-integration.md
docs/admin-guide-fa.md
docs/content-management.md
docs/production-checklist.md

The admin guide must be completely in Persian.

Explain how a lawyer can:

- Log in.
- Create an article.
- Publish a blog post.
- Upload a video.
- Add a new practice area.
- Update a lawyer profile.
- Review consultation requests.
- Approve testimonials.
- Change contact information.
- Preview content.

### 8. Final report

Provide:

1. Completed features.
2. Incomplete features.
3. Known bugs.
4. External services that need manual setup.
5. Environment variables that need configuration.
6. Database deployment status.
7. Security verification results.
8. Build status.
9. Deployment status.
10. Production launch checklist.

Never claim a feature or service has been configured unless it has actually been tested.

The project is complete only when the website, dashboard, database, video workflow, and deployment process have been verified.

---

# END OF IMPLEMENTATION PLAN

Execute only the requested phase.

After each phase, stop, report results, and wait for the next phase instruction.
