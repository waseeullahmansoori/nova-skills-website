'use strict';

module.exports = {
  thiruvananthapuram: {
    layoutType: 'worked_example',
    pageTitle: 'Live Online Python, SQL & REST API Courses in Thiruvananthapuram | Nova Skills',
    metaDescription: 'Learn Python, SQL & REST APIs live online from Thiruvananthapuram. Features an IT support ticket-queue SQL normalization and reopen-test exercise.',
    h1: 'Live Online Python, SQL & REST API Training for Thiruvananthapuram',
    heroSubtitle: 'Structure chaotic IT helpdesk logs into searchable PostgreSQL/SQL queues and audit reopened-ticket edge cases without relocating from Technopark corridor.',
    firstScreenAnswer: 'Learners in Thiruvananthapuram (Trivandrum) can join Python Developer Professional, SQL & Relational Database Fundamentals, and REST APIs live interactive online in English.',
    heroAlt: 'Laptop displaying a Kanban ticket queue linked by teal arrows to an entity-relationship database schema sketch',
    heroCaption: 'Backend Queue & Reopen Test Lab • Thiruvananthapuram',
    contextHeading: 'Software & Database Support Demand Around Thiruvananthapuram',
    scope: 'City (Thiruvananthapuram / Technopark & DUK)',
    confidence: 'High',
    contextSummary: 'Technopark’s 540+ software companies (reporting INR 17,092 crore IT exports in FY 2025–26) alongside Digital University Kerala create steady entry expectations around relational schemas, status transitions, and cleanly tested REST payloads.',
    sources: [
      { label: 'Technopark Thiruvananthapuram', url: 'https://technopark.in/', date: 'FY 2025–26 / checked 2026-12-22', scope: 'City' },
      { label: 'Digital University Kerala (DUK)', url: 'https://duk.ac.in/', date: 'Verified 2026-12-22', scope: 'City' }
    ],
    decisionHeading: 'Pick Backend Depth Without Repeating Fundamentals',
    decisionIntro: 'Start directly with the SQL module if you already automate workflows in Python, or pick Python Developer Professional if you want full 3-month programming syntax.',
    coursesHeading: 'Thiruvananthapuram Backend & Data Shortlist',
    courseDecisions: {
      'python-developer': {
        whoSuits: 'Graduates building structured Python automation, object-oriented scripting, and database-backed utilities.',
        skipIf: 'You exclusively build browser UI styling and have zero backend goals.',
        expectedPractice: 'Modular CLI/API log processors with automated pytest assertions.',
        tradeoff: '3-Month / 120-hr core track (INR 17,999, demo-eligible).'
      },
      'sql-basics': {
        whoSuits: 'Support analysts and aspiring devs who need fast joins, group aggregations, indexing logic, and foreign-key safety.',
        skipIf: 'You already write production window queries and normalized schemas.',
        expectedPractice: 'Relational support-queue schema with transition audit history.',
        tradeoff: 'Lean 5-Week / 40-hr modular cert (INR 5,900; direct counselling/enrolment).'
      },
      'rest-apis': {
        whoSuits: 'Developers turning local functions into versioned HTTP endpoints with proper 400/404/409 conflict validation.',
        skipIf: 'You still need basic Python syntax or database fundamentals first.',
        expectedPractice: 'Ticket status endpoint enforcing valid state-machine transitions.',
        tradeoff: 'Focused 1–2 Week / 20-hr intensive sprint (INR 6,900; direct counselling/enrolment).'
      }
    },
    exercise: {
      formatBadge: 'Worked SQL & Queue Normalization',
      title: 'IT Support Ticket Logs to Searchable Queue (With Reopened-Ticket Test)',
      intro: 'Storing "status_note" inside a free-text spreadsheet column loses reopen history every time an issue relapses. Normalize events cleanly across parent tickets and state transitions.',
      starterDescription: 'Mock chronological raw support events demonstrating why overwriting a single status column hides repeat faults:',
      sampleTable: {
        headers: ['Event ID (Mock)', 'Ticket ID', 'Reporter Note', 'Timestamp', 'Event Action'],
        rows: [
          ['EV-11', 'TK-301', 'VPN client timeout on Linux', '10:05', 'CREATED -> OPEN'],
          ['EV-12', 'TK-301', 'Cleared cert cache; caller verified', '11:40', 'RESOLVED'],
          ['EV-13', 'TK-302', 'Printer queue offline Room 4B', '12:10', 'CREATED -> OPEN'],
          ['EV-14', 'TK-301', 'Timeout returned after 2h', '14:15', 'REOPENED -> IN_PROGRESS'],
          ['EV-15', 'TK-303', 'Duplicate ticket request cancelled', '15:00', 'CLOSED_DUPLICATE']
        ]
      },
      steps: [
        'Split data into two linked tables: `tickets(ticket_id PK, subject, current_status)` and `ticket_events(event_id PK, ticket_id FK, transition_state, occurred_at)`.',
        'Build a searchable queue SQL query prioritizing currently active tickets ordered by oldest unresolved transition plus reopen count.',
        'Add an explicit regression test checking reopen counts: querying `WHERE transition_state = \'REOPENED\'` must identify `TK-301` (`reopen_count = 1`) even if it later resolves again.',
        'Reject invalid REST transitions (`CLOSED_DUPLICATE -> RESOLVED` returns HTTP 409 Conflict).'
      ],
      workedOutput: 'Searchable SQL queue exposes active tickets (`TK-301 [REOPENED x1]`, `TK-302 [OPEN]`), lets coordinators filter strictly by `reopened_flag = true`, and logs SLA reopen loops accurately.',
      workedBullets: [
        'Audit history survives unlimited ticket re-openings without row overwrite loss.',
        'REST PUT `/tickets/TK-301/status` validates legal state transitions deterministically.'
      ],
      verificationCheck: 'Assert on sample rows: COUNT(*) of rows with `reopened_count > 0` equals exactly 1 (`TK-301`), while closed duplicate `TK-303` does not inflate reopen metrics.',
      takeaway: 'An append-only event log turns support queues from messy status guesses into reliable engineering metrics.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Can Thiruvananthapuram students join from home without travelling to a physical branch?',
        answer: 'Yes. Sessions for Thiruvananthapuram run 100% live online in English. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar—no physical campus exists in Kerala.'
      },
      {
        question: 'Do I need paid cloud databases for SQL and API exercises?',
        answer: 'No. Everything installs cleanly with PostgreSQL/SQLite and local Python on a standard 8GB RAM laptop without cloud billing risks.'
      }
    ],
    pathway: {
      title: 'Explore Programming Academy Tracks',
      description: 'See how SQL, REST APIs, Python, and Full Stack courses fit together.',
      href: '/academies/programming/',
      ctaLabel: 'Visit Programming Academy'
    }
  },

  kozhikode: {
    layoutType: 'portfolio_critique',
    pageTitle: 'Live Online Reels Editing, Social Media & Canva Courses in Kozhikode | Nova Skills',
    metaDescription: 'Learn Reels Editing, Social Media Growth & Canva Design live online from Kozhikode. Critique a bakery Reel 6-shot storyboard and opening-hook retention sheet.',
    h1: 'Live Online Reels Editing, Social Growth & Canva Training for Kozhikode',
    heroSubtitle: 'Compare opening visual hooks systematically with a 6-shot bakery storyboard and retention audit sheet from Kozhikode (Calicut).',
    firstScreenAnswer: 'Creators and small-business marketers in Kozhikode (Calicut) can join Reels & Shorts Editing, Social Media Marketing & Growth, and Canva Professional live online in English.',
    heroAlt: 'Overhead creator slate tabletop showing two mobile storyboard frames of plated bakery pastries beside camera lens and brass ring clamp light',
    heroCaption: 'Retention Storyboard Critique • Kozhikode Creator Lab',
    contextHeading: 'Digital Content & Commerce Context Across Kozhikode',
    scope: 'City (Kozhikode / Cyberpark) & District Commerce',
    confidence: 'Medium',
    contextSummary: 'Anchored by UL CyberPark’s IT workspaces alongside Malabar’s bustling food and retail brands, creators often blame algorithms when poor first-2-second framing actually drives early swipe-aways.',
    sources: [
      { label: 'UL CyberPark Kozhikode', url: 'https://www.ulcyberpark.com/', date: 'Verified 2026-12-22', scope: 'City' },
      { label: 'Kozhikode District Administration', url: 'https://kozhikode.nic.in/', date: 'Verified 2026-12-22', scope: 'District' }
    ],
    decisionHeading: 'Modular Tool Skills Without Overbuying Long Diplomas',
    decisionIntro: 'All three Kozhikode options are 4–6 week focused certifications (< INR 6,000) accessible via counselling and direct enrolment.',
    coursesHeading: 'Kozhikode Short Modular Certification Shortlist',
    courseDecisions: {
      'reels-editing': {
        whoSuits: 'Creators tightening vertical pacing, audio beat cuts, caption safe-zones, and retention hooks.',
        skipIf: 'You need long-form cinema colour grading or complex multi-cam documentary post-production.',
        expectedPractice: 'Three 15–30 second paced Reels using structured retention hooks.',
        tradeoff: '4-Week / 32-hr execution sprint (INR 3,900; no separate demo module—use Counselling).'
      },
      'social-media-marketing': {
        whoSuits: 'Small cafe/store owners and executives learning audience positioning, repeatable content pillars, and analytics audits.',
        skipIf: 'You want software-specific timeline editing lessons rather than campaign strategy.',
        expectedPractice: 'Monthly content calendar, hook matrix, and retention bottleneck review.',
        tradeoff: '6-Week / 48-hr strategic social cert (INR 5,900).'
      },
      'canva-pro': {
        whoSuits: 'Non-designers crafting consistent Reels cover grids, menu cards, and branded carousel templates rapidly.',
        skipIf: 'You plan to pursue commercial print preflight or complex photo retouching in Photoshop.',
        expectedPractice: 'Multi-format brand kit covering 9:16 covers, carousel slides, and story headers.',
        tradeoff: '4-Week / 32-hr visual layout cert (INR 4,900).'
      }
    },
    exercise: {
      formatBadge: 'Creator Portfolio Critique',
      title: 'Food Creator Bakery Reel: Two Opening Shots, 6-Shot Storyboard & Retention Sheet',
      intro: 'Test why Shot A (slow logo pan across empty bakery door) loses 60% of viewers within two seconds compared against Shot B (macro steam tear-open over glazed cardamom bun).',
      starterDescription: 'Inspect the 6-shot vertical framing breakdown before exporting 1080x1920:',
      beforeAfter: {
        before: 'Weak Opener (Shot A): 2.5s static storefront exterior + silent fade-in brand mark while slow music builds; viewers swipe past before any texture appears.',
        after: 'Strong Opener (Shot B): Immediate 0.0s overhead macro crisp tear-apart of flaky glazed bun, ambient crunch SFX at frame 6, paired with clean centred safe-zone caption line.'
      },
      sampleTable: {
        headers: ['Beat #', 'Time Window', 'Camera Angle & Subject (Mock)', 'On-Screen Safe-Zone Action'],
        rows: [
          ['Shot 1', '0.0–1.8s', 'Overhead close-up tear-open with warm steam', '3-word hook cue inside centre 1080x1350 zone'],
          ['Shot 2', '1.8–4.5s', 'Side-angle drizzle ladle pour (60fps slow touch)', 'Zero text blocking lower Instagram UI footer'],
          ['Shot 3', '4.5–7.5s', 'Medium rack tray pull-out from oven glow', 'Short process caption detailing glaze ingredient'],
          ['Shot 4', '7.5–10.5s', 'Quick 3-cut garnish sprinkle & tray plating', 'Sync beat cut cleanly on percussive audio hit'],
          ['Shot 5', '10.5–14.0s', 'Wide clean table tray contrast beside morning light', 'Show portion size clearly without cluttered props'],
          ['Shot 6', '14.0–17.0s', 'Calm clean box closure + timing tag overlay', 'Direct location/timing takeaway without shouting CTA']
        ]
      },
      steps: [
        'Compare retention percentage at 3s mark between Shot A mock opener and Shot B tactile opener in your tracking worksheet.',
        'Enforce caption padding: keep all Canva/edit typography clear of bottom 320px and right 150px UI overlay buttons.',
        'Export uniform 24/30fps vertical H.264 master with loudness normalized around -14 LUFS.'
      ],
      workedOutput: 'A reusable 6-shot Reel shooting sheet and retention diagnostic table separating weak branding intros from high-curiosity tactile hooks.',
      verificationCheck: 'Overlay a transparent 9:16 social UI safe-zone template over Shot 1 and Shot 6: confirm zero characters or key pastry edges touch muted/like icons or description folds.',
      takeaway: 'Never waste frames 1–45 on logo animations—show transformation or craft motion in frame one.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Can I book a 2-Day Free Demo on Kozhikode’s short Reels or Canva modules?',
        answer: 'Short 4–6 week modular courses under ₹12,000 do not carry a separate 2-day demo track. Use Book Live Online Course Counselling above to inspect syllabus expectations with an advisor before enrolling; sessions teach in English live online.'
      },
      {
        question: 'Do I need a mirrorless camera to complete Reels Editing tasks?',
        answer: 'No. Recent mid-range smartphones locked to 1080p/30fps with steady window light give clean raw clips for framing, pacing, and colour balance drills.'
      }
    ],
    pathway: {
      title: 'Step Into the Creator & Social Academy',
      description: 'Compare short-form strategy, content creator full tracks, and visual storytelling pathways.',
      href: '/academies/creator/',
      ctaLabel: 'Explore Creator Academy'
    }
  },

  thrissur: {
    layoutType: 'checklist',
    pageTitle: 'Live Online Photoshop, Brand Identity & E-Commerce Courses in Thrissur | Nova Skills',
    metaDescription: 'Learn Photoshop, Brand Identity Systems & E-Commerce Growth live online from Thrissur. Features a jewellery product colour calibration checklist and campaign comparison.',
    h1: 'Live Online Image Editing, Branding & E-Commerce Training for Thrissur',
    heroSubtitle: 'Eliminate yellow-cast bullion distortion on macro jewellery shots and decide cleanly between product-page fixes and full brand identity.',
    firstScreenAnswer: 'Learners in Thrissur (Trichur) can join Adobe Photoshop, Brand Identity Design & Visual Systems, and E-Commerce & Growth Marketing Specialist live online in English.',
    heroAlt: 'Macro studio jewellery lightbox showing gold necklace beside 24-patch colour reference card and digital histogram curves',
    heroCaption: 'Jewellery Colour Calibration Checklist • Thrissur Track',
    contextHeading: 'Jewellery Retail Accuracy & Visual Commerce in Thrissur',
    scope: 'District (Thrissur Trade) & Engineering Ecosystem',
    confidence: 'Medium',
    contextSummary: 'Across Thrissur’s renowned jewellery and fine retail trade alongside technical talent from GEC Thrissur, warm yellow showroom halogen lighting frequently shifts white-gold and diamond tones online unless photographers follow strict colour card workflows.',
    sources: [
      { label: 'Thrissur District Administration', url: 'https://thrissur.nic.in/', date: 'Verified 2026-12-22', scope: 'District' },
      { label: 'Government Engineering College Thrissur', url: 'https://gectcr.ac.in/', date: 'Verified 2026-12-22', scope: 'City' }
    ],
    decisionHeading: 'Fix Product-Level Image Trust Before Scaling Paid Brand Ads',
    decisionIntro: 'Pick Photoshop first for accurate catalogue assets, Brand Identity for cohesive packaging/typography, or E-Commerce Growth once your SKU visuals are reliable.',
    coursesHeading: 'Thrissur Design & E-Commerce Shortlist',
    courseDecisions: {
      'adobe-photoshop': {
        whoSuits: 'Product editors removing dust spots, balancing metallic highlights, and exporting sRGB-consistent catalogue grids.',
        skipIf: 'You need vector die-cut logo engineering or multi-channel ad scaling strategy.',
        expectedPractice: 'Non-destructive colour-grade masks, specular control, and clean catalogue exports.',
        tradeoff: 'Compact 6-Week / 48-hr modular cert (INR 6,900).'
      },
      'brand-identity-design': {
        whoSuits: 'Designers building complete typography pairings, rigid box branding, and lookbook grids.',
        skipIf: 'Your immediate problem is strictly clipping background noise off raw showroom photos.',
        expectedPractice: 'Cohesive multi-touchpoint identity guidelines and retail campaign boards.',
        tradeoff: 'Intermediate 8-Week / 64-hr visual system cert (INR 10,900).'
      },
      'ecommerce-growth-marketing-specialist': {
        whoSuits: 'Marketers scaling store traffic, catalogue retargeting, and landing CRO for high-consideration purchases.',
        skipIf: 'Your catalogue still lacks uniform background exposure and verified metal finish clarity.',
        expectedPractice: 'Funnel economics, product-page trust checklists, and attribution analytics.',
        tradeoff: 'Comprehensive 4-Month / 160-hr specialist track (INR 27,900, demo-eligible).'
      }
    },
    exercise: {
      formatBadge: 'Retouching & Product-vs-Campaign Checklist',
      title: 'Jewellery Retouching Colour Checklist & Product Page vs Brand Campaign Audit',
      intro: 'Never blend surreal editorial mood tints directly into SKU product gallery frames where buyers inspect exact yellow vs rose gold alloy tone.',
      starterDescription: 'Verify these 6 calibration and asset-separation controls before publishing macro jewellery sets:',
      checklistItems: [
        'Shoot first frame inside enclosed diffused lightbox holding neutral grey/24-patch colour reference card under identical LED Kelvin (5500K).',
        'Sample neutral grey patch in Camera Raw / Photoshop curves to neutralize warm ambient tint BEFORE touching local gold saturation.',
        'Use frequency/dust cleanup on macro clasp scratches WITHOUT airbrushing engraved hallmark clarity or authentic metal grain.',
        'Keep Product Page Frame 1 clean on neutral light background (>95% faithful sRGB colorimetry, zero moody filter presets).',
        'Restrict lifestyle warm ambient editorial filters strictly to Brand Campaign banners clearly distinct from the SKU inspection gallery.',
        'Verify sRGB IEC61966-2.1 ICC colour profile embedded on exported WebP/JPEG files so mobile Chrome matches desktop monitors.'
      ],
      sampleTable: {
        headers: ['Dimension', 'SKU Product Page Gallery', 'Brand Campaign Banner'],
        rows: [
          ['Primary Buyer Need', 'True-to-life finish, thickness & clasp scale', 'Aspiration, heritage mood & seasonal recall'],
          ['Color Treatment', 'Neutral white balance calibrated via grey card', 'Warm editorial film tint allowed within brand palette'],
          ['Background Style', 'Clean matte ivory/slate with soft natural shadow', 'Contextual fabric, box styling or atmospheric lighting']
        ]
      },
      steps: [
        'Complete all 6 checkboxes sequentially on raw lightbox shoots before opening campaign layouts.',
        'Export calibrated sRGB 1200x1200 product assets separately from 16:9 campaign heroes.'
      ],
      workedOutput: 'A clean dual-track asset pipeline where product buyers experience accurate finish representation while campaign banners preserve distinctive brand warmth without misleading SKU hues.',
      verificationCheck: 'Check grey-card pixel values inside RGB Info panel after balancing: R, G, and B channels on the neutral grey swatch should stay within ±3 units (e.g., 128, 129, 127).',
      takeaway: 'Mood belongs in campaign storytelling; product detail pages live and die on neutral colour honesty.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Does Thrissur have a Nova Skills offline studio or classroom?',
        answer: 'No. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar. All Thrissur learners join Live Interactive Online cohorts in English.'
      },
      {
        question: 'Can a jewellery showroom employee take Photoshop without prior design training?',
        answer: 'Yes. Photoshop starts from layer fundamentals, colour correction tools, and non-destructive retouching masks on a standard 8GB RAM computer.'
      }
    ],
    pathway: {
      title: 'Explore All Design & Visual Systems Tracks',
      description: 'Compare Photoshop, Brand Identity Systems, Illustrator, and UI/UX Design pathways.',
      href: '/academies/design/',
      ctaLabel: 'Visit Design Academy'
    }
  },

  malappuram: {
    layoutType: 'checklist',
    pageTitle: 'Live Online WordPress, Local SEO & Writing Courses in Malappuram | Nova Skills',
    metaDescription: 'Build tutor course websites, Local SEO hygiene & consent-aware parent replies live online from Malappuram. Includes a parent FAQ clarity checklist.',
    h1: 'Live Online WordPress, Local SEO & Workplace Writing Training for Malappuram',
    heroSubtitle: 'Replace messy social image posts with an accessible course webpage, verified enquiry notice, and parent-ready FAQ structure.',
    firstScreenAnswer: 'Educators and learners in Malappuram can join WordPress Website Design & Management, Local SEO & Google Business Profile, and Business Communication & Workplace Writing live online in English.',
    heroAlt: 'Study desk showing an open weekly lesson planner beside a smartphone displaying a mobile course enquiry form with consent toggles',
    heroCaption: 'Educator Page & Consent Check • Malappuram Track',
    contextHeading: 'Higher Education & Coaching Transparency Across Malappuram',
    scope: 'District (Malappuram & University of Calicut) + Kerala Skill Network',
    confidence: 'Medium',
    contextSummary: 'Malappuram’s dense college corridor anchored by the University of Calicut (Thenhipalam) and ASAP Kerala skill parks creates constant communication needs between independent tutors, students, and parents seeking transparent syllabus and fee facts.',
    sources: [
      { label: 'University of Calicut (Malappuram Dist.)', url: 'https://uoc.ac.in/', date: 'Verified 2026-12-22', scope: 'District' },
      { label: 'ASAP Kerala Digital Skilling', url: 'https://asapkerala.gov.in/', date: 'Verified 2026-12-22', scope: 'State' }
    ],
    decisionHeading: 'Modular Educator Stack Without Heavy Agency Overhead',
    decisionIntro: 'All three Malappuram picks are focused 4–6 week modules tailored to building, discovering, and communicating verified training offers.',
    coursesHeading: 'Malappuram Educator & Digital Ops Shortlist',
    courseDecisions: {
      'wordpress-cert': {
        whoSuits: 'Educators and SME builders creating structured CMS pages, downloadable syllabi, and clean mobile navigation.',
        skipIf: 'You intend to write custom React backends or code from scratch.',
        expectedPractice: 'Responsive course page structure with accessible forms and fast mobile images.',
        tradeoff: 'Focused 6-Week / 48-hr CMS build cert (INR 6,900).'
      },
      'local-seo': {
        whoSuits: 'Legitimate local-facing operators and verified physical centres optimizing eligibility-compliant Google Business Profiles.',
        skipIf: 'You run purely online with no in-person contact (GBP strictly forbids online-only listings).',
        expectedPractice: 'Citation NAP consistency audits, eligibility compliance verification, and structured local schema.',
        tradeoff: '5-Week / 40-hr discovery hygiene cert (INR 5,900).'
      },
      'business-communication': {
        whoSuits: 'Trainers, coordinators, and graduates upgrading structured email drafting, parent notices, and polite escalation scripts.',
        skipIf: 'You are seeking formal IELTS fluency drills rather than workplace written formats.',
        expectedPractice: 'Consent-first enquiry templates, transparent FAQ copy, and parent summary packs.',
        tradeoff: '4-Week / 32-hr communication module (INR 4,900).'
      }
    },
    exercise: {
      formatBadge: 'Course Page & Consent Checklist',
      title: 'Verified Tutor Course Page Draft, Consent Reply & Parent FAQ Clarity Check',
      intro: 'Many coaching flyers bury batch timings, total fees, and refund rules until an aggressive phone call. Draft an upfront page block, a consent-aware confirmation note, and a crisp parent check.',
      starterDescription: 'Verify every tutor landing page against these 5 compliance & clarity gates before taking leads:',
      checklistItems: [
        'State delivery mode plainly above fold: specify exact class timing window (e.g., Tue/Thu/Sat 6:30–8:00 PM) and whether sessions run in person at a verified address or online.',
        'Include an explicit unchecked consent check ("Send me syllabus and batch dates on WhatsApp/Email; I understand no automated calls") before phone submit.',
        'Add zero fake promises ("100% Top Rank Guaranteed")—replace slogans with syllabus topic counts, practice quizzes, and instructor contact info.',
        'Verify Google Business Profile eligibility rule: only create a GBP if students legitimately visit the stated physical tuition premises during posted hours.',
        'Run the 3-question Parent Clarity Test against drafted copy: Fee schedule, Refund cut-off date, and Direct guardian progress update rule visible in plain English.'
      ],
      steps: [
        'Draft a crisp 1-screen WordPress course header showing Topics, Hours, Total Fee, and Batch Schedule above the enquiry box.',
        'Configure a polite, consent-aware auto-confirmation reply repeating ONLY what the student opted in for plus a direct opt-out instruction.',
        'Stress-test FAQ wording aloud from a cautious parent’s viewpoint to eliminate jargon.'
      ],
      workedOutput: 'Example Consent-Aware Reply Template: "Thank you for requesting the [Subject] batch schedule for [Term]. Sessions run Tue/Thu/Sat evenings [Timing] via [Mode], total fee ₹[Amount] (no extra registration hidden). Reply STOP anytime to pause follow-ups."',
      verificationCheck: 'Read your drafted page without clicking Contact: can a parent immediately answer (1) total fee, (2) offline vs online mode, and (3) instructor refund rule within 15 seconds?',
      takeaway: 'Upfront written transparency converts skeptical families far faster than vague "Call for Fee Details" posters.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Does Local SEO allow tutors teaching exclusively online from home in Malappuram to verify a Google Business Profile?',
        answer: 'No. Under official Google Business Profile guidelines, online-only services are ineligible. Local SEO teaches legitimate eligibility checks first alongside on-page local relevance.'
      },
      {
        question: 'Is there a Nova Skills Malappuram classroom centre?',
        answer: 'No. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar. Malappuram students participate in Live Interactive Online classes taught in English.'
      }
    ],
    pathway: {
      title: 'Explore Communication & No-Code Web Tracks',
      description: 'Compare workplace writing and WordPress/No-Code courses for educators and professionals.',
      href: '/academies/no-code-web/',
      ctaLabel: 'Visit No-Code Web Academy'
    }
  },

  chennai: {
    layoutType: 'career_comparison',
    pageTitle: 'Live Online Premiere Pro, After Effects & DaVinci Courses in Chennai | Nova Skills',
    metaDescription: 'Compare Adobe Premiere Pro, After Effects, DaVinci Resolve & integrated Video Editing live online from Chennai. Includes mixed-camera timeline & delivery checklist.',
    h1: 'Live Online Video Editing, Motion Design & Colour Grading Training for Chennai',
    heroSubtitle: 'Separate assembly editing, motion compositing, and colour finishing cleanly across mixed-camera footage from Chennai.',
    firstScreenAnswer: 'Post-production learners in Chennai (Madras) can choose modular Premiere Pro, After Effects, and DaVinci Resolve certifications—or compare them against the integrated 4-month Professional Video Editing track live online.',
    heroAlt: 'Three studio editing monitors showing multi-track teal timeline clips, Bezier motion curve graphs, and glowing circular colour vectorscopes',
    heroCaption: 'Edit vs Motion vs Grade Comparison • Chennai Post Lab',
    contextHeading: 'AVGC-XR & Creative Post-Production Demand in Chennai',
    scope: 'City (Chennai) & Tamil Nadu Creative Tech Policy',
    confidence: 'High',
    contextSummary: 'Anchored by TIDEL Park, IIT Madras creative-tech ecosystems, and Tamil Nadu’s AVGC-XR policy centre push, studio coordinators regularly split rough-cut editorial, After Effects title rigs, and DaVinci colour passes across clean XML/AAF handoffs.',
    sources: [
      { label: 'TIDEL Park Limited Chennai', url: 'https://www.tidelpark.com/', date: 'Verified 2026-12-22', scope: 'City' },
      { label: 'IIT Madras Ecosystem', url: 'https://www.iitm.ac.in/', date: 'Verified 2026-12-22', scope: 'City' }
    ],
    decisionHeading: 'Compare Single-Tool Modules vs Integrated Video Career Track',
    decisionIntro: 'Notice we refined Chennai from the 3 standalone finishing certifications to include Professional Video Editing (demo-eligible) so career switchers can evaluate single-tool upskilling against the 160-hour integrated workflow.',
    coursesHeading: 'Chennai Post-Production Shortlist (4 Validated Options)',
    courseDecisions: {
      'adobe-premiere-pro': {
        whoSuits: 'Editors locking narrative rhythm, multi-cam audio sync, proxy workflows, and rough-to-fine cuts.',
        skipIf: 'You exclusively design 2D motion titles or finish colour grades on locked edits.',
        expectedPractice: 'Synchronized multi-cam cuts with normalized dialogue and clean XML exports.',
        tradeoff: 'Focused 6-Week / 48-hr modular cert (INR 7,900).'
      },
      'after-effects': {
        whoSuits: 'Motion designers building lower-thirds rigs, clean keyframed infographics, tracking cleanups, and ProRes alphas.',
        skipIf: 'You need general narrative storytelling edits rather than compositing/animation.',
        expectedPractice: 'Motion graphics MOGRT templates, graph-editor curves, and alpha mattes.',
        tradeoff: '8-Week / 64-hr motion specialization (INR 8,900).'
      },
      'davinci-resolve': {
        whoSuits: 'Colourists and finishers unifying S-Log/Rec.709 mixed cameras using nodes, scopes, and broadcast loudness checks.',
        skipIf: 'You have not yet mastered timeline cut pacing.',
        expectedPractice: 'Mixed-camera shot-matched timelines balanced on waveform and vectorscope.',
        tradeoff: '8-Week / 64-hr grading cert (INR 7,900).'
      },
      'video-pro': {
        whoSuits: 'Career starters seeking a cohesive 4-month workflow combining editing, motion graphics basics, and showreel feedback.',
        skipIf: 'You already edit professionally and only want one 8-week DaVinci or After Effects boost.',
        expectedPractice: 'Showreel pieces spanning story edit, motion packaging, and finishing delivery.',
        tradeoff: '4-Month / 160-hr integrated path (INR 24,900, 2-Day Free Demo eligible).'
      }
    },
    exercise: {
      formatBadge: 'Pipeline Separation & QC Checklist',
      title: 'Mixed-Camera Footage: Edit vs Motion vs Grading Pipeline + Delivery Check',
      intro: 'Trying to colour-grade, animate keyframes, and trim rough dialogue cuts all on an un-locked messy V1–V8 timeline destroys render stability. Sequence the three stages cleanly below.',
      starterDescription: 'Sample 4-track mixed-camera assembly (A-Cam 4K Log 24fps + B-Cam Rec.709 25fps + Lav Audio + Graphics):',
      sampleTable: {
        headers: ['Pipeline Stage', 'Primary Software Role', 'Strict Lock Rule Before Next Handoff', 'Common Mistake Avoided'],
        rows: [
          ['1. Offline Edit & Audio Sync', 'Premiere Pro', 'Normalize mismatched framerates & lock picture edit timecode BEFORE heavy FX', 'Recutting late breaks keyframe timing and node grades'],
          ['2. Motion Compositing', 'After Effects', 'Export transparent ProRes 4444 overlays or MOGRT plates cleanly on dedicated top track', 'Dynamic Link nesting lag inside colour grading timelines'],
          ['3. Shot-Match & Finish', 'DaVinci Resolve', 'Unify A-Cam Log to B-Cam Rec.709 baseline on Group Pre-Clip nodes BEFORE creative look', 'Grading clip-by-clip without unifying skin-tone exposure first']
        ]
      },
      steps: [
        'Ingest mixed A-Cam Log + B-Cam Rec.709 clips using ProRes Proxy transcoding and synchronize audio tracks via waveform before any cutting.',
        'Lock editorial picture trim (`V1-Locked_v03`), keep flattened motion graphic overlays cleanly on V3 with alpha channel, and export clean XML.',
        'Grade in DaVinci Resolve checking Waveform (luma 0–100% legal ceiling) and Vectorscope skin-tone line, then check integrated loudness at -14 LUFS.'
      ],
      workedOutput: 'Final Delivery Checklist Passed: (1) Clean 16:9 Rec.709 Master `.mp4/.mov`, (2) Textless Clean Master (no lower-thirds baked), (3) Verified `.srt` caption file synced cleanly, (4) Dialogue stems peaking below -1.0 dBTP.',
      verificationCheck: 'Play the final render muted and at 2x speed watching only lower-thirds alignment, jump-cut flashes, and black 1-frame gaps at edit boundaries; confirm zero offline-font warnings or out-of-gamut clipping.',
      takeaway: 'Clean post-production speed comes from discipline between Picture Lock, Motion Overlay, and Colour Finish—not faster GPU hardware alone.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Does Nova Skills run offline editing labs in Adyar or T. Nagar, Chennai?',
        answer: 'No. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar. All Chennai students join live interactive online classes in English.'
      },
      {
        question: 'What RAM and GPU configuration handles Premiere Pro, After Effects & DaVinci smoothly?',
        answer: '16GB RAM (minimum 8GB for basic Premiere cuts) with an SSD and dedicated 4GB+ VRAM GPU provides comfortable timeline scrubbing, especially when using low-res proxies.'
      }
    ],
    pathway: {
      title: 'Compare Video & Motion Academy Programs',
      description: 'Review Premiere Pro, After Effects, DaVinci Resolve, and AI Video Production together.',
      href: '/academies/video-motion/',
      ctaLabel: 'Visit Video & Motion Academy'
    }
  },

  madurai: {
    layoutType: 'checklist',
    pageTitle: 'Live Online Graphic Design, Shopify & Photoshop Courses in Madurai | Nova Skills',
    metaDescription: 'Learn Graphic Design, Shopify Store Ops & Photoshop live online from Madurai. Features a textile swatch variant matrix & product photography standardization guide.',
    h1: 'Live Online Graphic Design, Shopify & Photoshop Training for Madurai',
    heroSubtitle: 'Eliminate dyed fabric return disputes with colour-checked swatch variants and structured Shopify storefront grids from Madurai.',
    firstScreenAnswer: 'Learners and merchants in Madurai can train live online in Graphic Design Professional, Shopify Store Design & E-Commerce Operations, and Adobe Photoshop in English.',
    heroAlt: 'Woven maroon, indigo, saffron, teal and navy physical textile swatches pinned beside a clean minimalist online storefront variant grid mockup',
    heroCaption: 'Textile Swatch Variant Grid • Madurai Storefront Lab',
    contextHeading: 'Heritage Textile Retail & Digital Storefronts in Madurai',
    scope: 'District (Madurai) & StartupTN Southern Hub',
    confidence: 'Medium',
    contextSummary: 'Across Madurai’s celebrated cotton/handloom garment belt and StartupTN regional hubs, inconsistent smartphone flash shots distort indigo, magenta, and mustard shades, inflating size-and-colour return costs once stores scale onto Shopify.',
    sources: [
      { label: 'Madurai District Administration', url: 'https://madurai.nic.in/', date: 'Verified 2026-12-22', scope: 'District' },
      { label: 'StartupTN (Tamil Nadu Startup Mission)', url: 'https://startuptn.in/', date: 'Verified 2026-12-22', scope: 'State / Regional' }
    ],
    decisionHeading: 'Balance Design Foundations, Shopify Architecture, and Image Retouching',
    decisionIntro: 'Pick Graphic Design for end-to-end packaging & brand marketing, Shopify for store merchandising/checkout ops, or Photoshop purely to fix variant SKU consistency.',
    coursesHeading: 'Madurai Design & Storefront Shortlist',
    courseDecisions: {
      'graphic-design-pro': {
        whoSuits: 'Design beginners mastering Illustrator, Photoshop, InDesign packaging, and brand stationery.',
        skipIf: 'You exclusively want Shopify liquid/app configuration rather than creative design tools.',
        expectedPractice: 'Complete packaging/catalog layout systems and visual identity deliverables.',
        tradeoff: 'Comprehensive 4-Month / 160-hr diploma track (INR 24,900, demo-eligible).'
      },
      'shopify-cert': {
        whoSuits: 'Sellers and D2C operators organizing variant collections, shipping zones, COD/payment rules, and theme SEO.',
        skipIf: 'You need deep Adobe brand identity training rather than store operations.',
        expectedPractice: 'Multi-variant Shopify storefront with standardized swatch selectors & checkout policies.',
        tradeoff: 'Focused 8-Week / 64-hr store ops cert (INR 9,900, demo-eligible).'
      },
      'adobe-photoshop': {
        whoSuits: 'Catalog editors unifying fabric lighting, macro weave zoom crops, and clean banner compositing.',
        skipIf: 'You need shipping zone logic or Shopify admin operations.',
        expectedPractice: 'Calibrated SKU sets maintaining true dye colour across mobile screens.',
        tradeoff: 'Lean 6-Week / 48-hr image tool cert (INR 6,900).'
      }
    },
    exercise: {
      formatBadge: 'Swatch Grid & Photo Standardization',
      title: 'Textile Merchant Fabric Variant Grid & Standardized Swatch Photo Guide',
      intro: 'Unstructured "Product-Blue-New-2.jpg" filenames and uneven window shadows turn a 12-shade cotton collection into an unusable scroll maze.',
      starterDescription: 'Inspect the 4 standardized variant fields and photography checkpoints for an illustrative Madurai textile SKU matrix:',
      checklistItems: [
        'Use fixed camera height (90-degree flat lay or mannequin bust) and locked daylight white balance (5200K–5600K) across ALL colourways.',
        'Include one 100% macro border/weave detail tile (`variant_zoom.webp`) alongside full-drape Frame 1 so weave gauge stays honest.',
        'Match swatch colour dot hex values in Shopify directly to neutral-lit calibrated fabric samples rather than arbitrary stock icons.',
        'Adopt strict file naming (`kurti-cotton-indigo-front.webp`, `kurti-cotton-indigo-swatch.webp`) eliminating ambiguous duplicates.',
        'Show washing/shrinkage notes cleanly inside Shopify variant metafields rather than burying care tags inside low-res image collages.'
      ],
      sampleTable: {
        headers: ['Variant SKU (Mock)', 'Standard Colour Label', 'Shopify Option Taxonomy', 'Gallery Image Pair Required'],
        rows: [
          ['MD-COT-IND01', 'Deep Indigo', 'Color: Deep Indigo | Size: M–XXL', 'Full flat/drape front + 1:1 macro weave patch'],
          ['MD-COT-SAF02', 'Warm Saffron', 'Color: Warm Saffron | Size: M–XXL', 'Matched angle/lighting crop + border thread closeup'],
          ['MD-COT-MAR03', 'Temple Maroon', 'Color: Temple Maroon | Size: M–XXL', 'Neutral background (no yellow tungsten shift)']
        ]
      },
      steps: [
        'Set consistent 4:5 portrait crop ratios across all variant thumbnails inside Photoshop before bulk WebP export.',
        'Configure Shopify Colour Swatch metafields mapping exact variant thumbnails directly when shoppers tap shade dots.'
      ],
      workedOutput: 'A clean 3-column Shopify storefront variant grid where switching shades swaps calibrated garment + border shots instantaneously without layout flicker.',
      verificationCheck: 'Open the storefront on a phone and toggle Indigo -> Saffron -> Maroon rapidly: verify framing scale stays identical and white background tint never jumps warm-to-cool.',
      takeaway: 'Predictable swatch grids reduce buyer hesitation far better than flash promotional badges pasted over fabric photos.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Is there a physical Nova Skills classroom in Anna Nagar, Madurai?',
        answer: 'No. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar. Learners in Madurai connect through screen-shared Live Online critique cohorts.'
      },
      {
        question: 'Can a handloom or apparel seller join Shopify Store Design without knowing coding?',
        answer: 'Yes. Shopify Store Design teaches theme customization, collection metafields, swatch setup, and store operations cleanly without requiring HTML/Liquid coding.'
      }
    ],
    pathway: {
      title: 'Step Into the No-Code & Shopify E-Commerce Academy',
      description: 'Compare Shopify Store Design, WooCommerce/WordPress, and full E-Commerce Web Mastery.',
      href: '/academies/no-code-web/',
      ctaLabel: 'Visit No-Code Web Academy'
    }
  },

  tiruchirappalli: {
    layoutType: 'career_comparison',
    pageTitle: 'Live Online Blender 3D, Cinema 4D & Pitch Courses in Tiruchirappalli | Nova Skills',
    metaDescription: 'Compare Blender 3D, Cinema 4D Product Animation & Business Storytelling live online from Tiruchirappalli (Trichy). Includes static render vs assembly pitch comparison.',
    h1: 'Live Online 3D Modeling, Product Animation & Pitch Training for Tiruchirappalli',
    heroSubtitle: 'Decide cleanly between static exploded renders and short assembly animations when explaining complex components to engineering buyers in Trichy.',
    firstScreenAnswer: 'Learners in Tiruchirappalli (Trichy / Tiruchi) can join Blender 3D Modeling, Materials & Rendering, Cinema 4D Motion Graphics, and Presentation Skills & Business Storytelling live online in English.',
    heroAlt: 'Isometric industrial valve cutaway rotating inside a glowing teal CAD wireframe turntable grid on a dark navy display',
    heroCaption: 'Component Render vs Assembly Pitch • Trichy 3D Lab',
    contextHeading: 'Heavy Fabrication & Technical Visualization Context in Tiruchirappalli',
    scope: 'City (Trichy / NIT) & Industrial Fabrication Ecosystem',
    confidence: 'High',
    contextSummary: 'Surrounding BHEL’s heavy boiler fabrication ecosystem and NIT Tiruchirappalli’s technical campus, subcontract engineers and graduate designers regularly need to explain internal valve, flange, and seal tolerances visually to buyers during rapid technical reviews.',
    sources: [
      { label: 'Bharat Heavy Electricals Limited (BHEL Context)', url: 'https://www.bhel.com/', date: 'Verified 2026-12-22', scope: 'National / Trichy Complex' },
      { label: 'NIT Tiruchirappalli', url: 'https://www.nitt.edu/home/', date: 'Verified 2026-12-22', scope: 'City' }
    ],
    decisionHeading: 'When to Render Still Cutaways vs Animated Assemblies vs Buyer Slides',
    decisionIntro: 'Notice all three Trichy modules are short certifications (< INR 10,000, Counselling primary action) — combine only what matches your target output.',
    coursesHeading: 'Tiruchirappalli 3D & Communication Shortlist',
    courseDecisions: {
      'blender-cert': {
        whoSuits: 'Beginners and engineering grads learning open-source 3D modeling, brushed metal PBR shaders, and clean Cycles/EEVEE studio turntables.',
        skipIf: 'You already work exclusively inside Cinema 4D broadcast motion teams.',
        expectedPractice: 'Three-angle shaded mechanical parts and exploded assembly stills.',
        tradeoff: '8-Week / 64-hr open-source 3D cert (INR 9,900; direct counselling/enrolment).'
      },
      'cinema-4d-cert': {
        whoSuits: 'Motion designers creating smooth product exploded animations, MoGraph clones, and broadcast visuals.',
        skipIf: 'You want zero software license commitment—Blender is completely free.',
        expectedPractice: '8–12 second exploded assembly animation loops with clean lighting.',
        tradeoff: '8-Week / 64-hr Cinema 4D motion cert (INR 9,900).'
      },
      'presentation-skills': {
        whoSuits: 'Technical leads structuring 5-minute buyer decks so visual renders reinforce tolerances, delivery lead-time, and cost logic.',
        skipIf: 'You solely build raw 3D models cleanly in a studio back-office.',
        expectedPractice: 'Decision-first technical pitch narrative with annotated component slides.',
        tradeoff: '5-Week / 40-hr storytelling & executive deck cert (INR 5,900).'
      }
    },
    exercise: {
      formatBadge: 'Visual Format Decision & Pitch Structure',
      title: 'Explaining a Machine Component: Static Cutaway Render vs Assembly Animation Pitch',
      intro: 'Full 3D animation takes 4x longer to light and render than clear still views. Match render complexity directly to how buyers decide.',
      starterDescription: 'Compare format choice and structure a crisp 4-slide buyer engineering pitch around one mock multi-part industrial valve:',
      sampleTable: {
        headers: ['Buyer Question', 'Best Visual Deliverable', 'Render Budget Note', 'Pitch Slide Cue'],
        rows: [
          ['"Does the bronze seat clear our flange?"', 'Still Orthogonal + Iso Cutaway PNG (1920px)', 'Fast (~20 mins Cycles)', 'Slide 2: Tolerance dimensions + sealing contact arrows'],
          ['"How do technicians service internal gasket?"', '10-sec Exploded Vertical Sequence MP4', 'Medium (~2–4 hrs render farm/EEVEE)', 'Slide 3: 3-step disassembly motion loop with zero music distraction'],
          ['"Can two surface grades be stocked?"', 'Dual Shader Comparison Swatch Render', 'Fast', 'Slide 4: Matte cast housing vs machined finish comparison']
        ]
      },
      steps: [
        'Start buyer pitch Slide 1 with exact duty problem & dimensional envelope BEFORE showing beauty renders.',
        'Use clean cutaway still frames on Slide 2 where engineers read tolerances calmly without chasing moving cameras.',
        'Embed one tight 10-second loop ONLY on Slide 3 where seal assembly movement prevents text explanation overload.'
      ],
      workedOutput: 'A focused 4-slide pitch storyboard combining two crisp transparent cutaway stills + one 10s exploded loop explaining seal maintenance clearly inside 3 minutes.',
      verificationCheck: 'Pause the 10-second exploded animation at frame 120: is every internal washer, housing lug, and seal ring unobstructed and distinct from background contrast?',
      takeaway: 'Never render a 60-second sweeping fly-around when two clean cutaway stills and one 8-second assembly clip answer buyer concerns cleanly.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Can I book a Live Online Demo for Trichy’s 8-week Blender or Cinema 4D certs?',
        answer: 'Individual 8-week 3D tool certs use direct Course Counselling rather than 2-day group demos; click Book Live Online Counselling to match hardware (16GB RAM/GPU recommended) and pick your schedule.'
      },
      {
        question: 'Does Nova Skills run a studio near Thillai Nagar or BHEL Township?',
        answer: 'No. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar. All Tiruchirappalli sessions run Live Interactive Online in English.'
      }
    ],
    pathway: {
      title: 'Browse Full 3D & Visualization Academy Options',
      description: 'Compare 5-Month 3D Visualisation Professional (with free demo) against 8-week tool certifications.',
      href: '/academies/3d/',
      ctaLabel: 'Explore 3D Academy'
    }
  },

  salem: {
    layoutType: 'worked_example',
    pageTitle: 'Live Online Excel, TallyPrime & Office Courses in Salem | Nova Skills',
    metaDescription: 'Learn Microsoft Excel Business Reporting, TallyPrime GST & Office Productivity live online from Salem. Features a 5-row distributor return & double-entry reconciliation CSV.',
    h1: 'Live Online Excel, TallyPrime GST & Office Training for Salem',
    heroSubtitle: 'Catch unposted credit notes and duplicate stock vouchers across 5-row wholesale distributor ledgers without end-of-month panic.',
    firstScreenAnswer: 'Learners and billing teams in Salem can enrol live online in Microsoft Excel — Business Reporting & Data Analysis, TallyPrime — Accounting & GST Compliance, and Office Productivity Professional in English.',
    heroAlt: 'Warehouse kraft inventory tags linked by dotted connector line to a clean five-row stock and ledger reconciliation worksheet',
    heroCaption: 'Stock & Return Reconciliation Lab • Salem Commerce Track',
    contextHeading: 'Wholesale Ledger & MSME Compliance Context in Salem',
    scope: 'District (Salem Commerce) & TN Directorate of MSME',
    confidence: 'Medium',
    contextSummary: 'Across Salem’s steel, sago/agro-wholesale, and textile MSME clusters under Tamil Nadu’s Industries & Commerce ecosystem, accounting assistants routinely reconcile physical warehouse dispatch tags against TallyPrime vouchers where late returns distort closing inventory.',
    sources: [
      { label: 'Salem District Administration', url: 'https://salem.nic.in/', date: 'Verified 2026-12-22', scope: 'District' },
      { label: 'TN Directorate of Industries & Commerce (MSME)', url: 'https://www.msmeonline.tn.gov.in/', date: 'Verified 2026-12-22', scope: 'State / MSME' }
    ],
    decisionHeading: 'Compare Standalone Excel vs TallyPrime GST vs Combined Office Suite',
    decisionIntro: 'Pick Office Productivity Professional (demo-eligible) for comprehensive cross-suite literacy, or target solely Excel or TallyPrime.',
    coursesHeading: 'Salem Accounting & Reporting Shortlist',
    courseDecisions: {
      'microsoft-excel': {
        whoSuits: 'MIS clerks and supervisors mastering XLOOKUP/INDEX-MATCH reconciliations, Pivot variance sheets, and formula error trapping.',
        skipIf: 'You exclusively need GST return voucher posting inside TallyPrime.',
        expectedPractice: 'Automated variance flags catching negative stock and missing vouchers.',
        tradeoff: 'Targeted 6-Week / 48-hr Excel reporting cert (INR 5,900).'
      },
      'tally-gst': {
        whoSuits: 'Accounts trainees recording debit/credit notes, HSN summaries, GSTR-1/3B checks, and TDS entries accurately.',
        skipIf: 'Your work stays solely inside operations/warehouse spreadsheets.',
        expectedPractice: 'Clean credit-note adjustments, ledger ageing, and GST audit exports.',
        tradeoff: 'Comprehensive 10-Week / 80-hr accounting cert (INR 6,900).'
      },
      'office-pro': {
        whoSuits: 'Graduates building workplace readiness across Word, Excel, PowerPoint, and cloud documentation.',
        skipIf: 'You already know core Office apps and strictly need specialized Tally GST accounting.',
        expectedPractice: 'Business reports, formatted slide briefs, and tracking sheets.',
        tradeoff: '3-Month / 96-hr foundation track (INR 12,900, 2-Day Free Demo eligible).'
      }
    },
    exercise: {
      formatBadge: 'Worked 5-Row Ledger Reconciliation',
      title: 'Distributor Order, Return & Double-Entry Catch (5-Row Worked Example)',
      intro: 'Notice row 3 below: Closing Expected (`105`) differs by `20` from Physical Count (`125`) — typical when a dispatch voucher is booked twice OR cancelled without reversing stock.',
      starterDescription: 'Inspect all 5 illustrative mock distributor inventory rows (`Expected Closing = Opening + Inward - Sales + Returns`):',
      sampleTable: {
        headers: ['Date (Mock)', 'SKU Code', 'Open / In / Sale / Ret', 'Expected Closing', 'Physical Count & Audit Flag'],
        rows: [
          ['01-Nov', 'PIPE-HDPE-25', '120 + 40 - 35 + 0', '125', '125 — Balanced (INV-101)'],
          ['02-Nov', 'VALVE-BR-15', '60 + 0 - 12 + 3', '51', '51 — Credit Note CRN-019 Verified (+3 return)'],
          ['03-Nov', 'PIPE-HDPE-25', '125 + 0 - 20 + 0', '105', '125 — MISMATCH (+20): Check Double-Posted Sale INV-104'],
          ['04-Nov', 'CLAMP-GI-40', '200 + 50 - 60 + 5', '195', '195 — CRN-022 Balanced'],
          ['05-Nov', 'VALVE-BR-15', '51 + 25 - 18 + 0', '58', '58 — Balanced (INV-109)']
        ]
      },
      steps: [
        'Use formula `=C2+D2-E2+F2` for `Closing Expected` so returns add cleanly rather than being subtracted by sign mistakes.',
        'Compute `=IF(G2=H2,"OK","VARIANCE: " & (H2-G2))` across every row to highlight `03-Nov (+20)` immediately.',
        'Group voucher refs via PivotTable COUNTIF check: notice if `INV-104` appears twice or physical gate pass stayed uncancelled.'
      ],
      workedOutput: 'Catching Row 3 (+20 discrepancy on PIPE-HDPE-25) BEFORE monthly GST filing prevents overstating outward taxable sales and fixes stock valuation back to verified `125` units.',
      verificationCheck: 'Compute `SUM(Variance Column)` and confirm `COUNTIF(voucher_ref_range, voucher_ref) = 1` across the entire sample sheet — zero duplicates allowed.',
      takeaway: 'Never reconcile stock manually at month-end—pair physical tags with voucher-reference uniqueness checks every evening.',
      downloadUrl: '/downloads/exercises/salem-stock-reconciliation-sample.csv',
      downloadLabel: 'Download 5-Row Distributor Stock Sheet (CSV)'
    },
    qna: [
      {
        question: 'Does Salem have a local Nova Skills classroom near Five Roads or Fairlands?',
        answer: 'No. Nova Skills does not run offline branches in Salem. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar; all Salem batches run Live Interactive Online in English.'
      },
      {
        question: 'Does TallyPrime practice require buying a full commercial Tally licence?',
        answer: 'Learners practice educational workflows cleanly using educational-mode setups and structured sample company ledgers on Windows PCs without enterprise billing.'
      }
    ],
    pathway: {
      title: 'Browse Office Productivity & Tally Academy',
      description: 'Compare MIS Analytics, Excel, TallyPrime GST, and Google Workspace pathways.',
      href: '/academies/office-productivity/',
      ctaLabel: 'Visit Office Productivity Academy'
    }
  },

  hosur: {
    layoutType: 'worked_example',
    pageTitle: 'Live Online MIS, n8n Automation & Google Workspace Courses in Hosur | Nova Skills',
    metaDescription: 'Learn MIS BI, n8n Workflow Automation & Google Workspace live online from Hosur. Features a shift-handover supplier delay board and duplicate alert prevention test.',
    h1: 'Live Online MIS, n8n Workflow & Workspace Training for Hosur',
    heroSubtitle: 'Automate late supplier escalation alerts cleanly across shift changes without flooding WhatsApp/Slack channels with repeated notifications.',
    firstScreenAnswer: 'Shift coordinators and operations teams in Hosur (Krishnagiri belt) can enrol live online in MIS & Business Intelligence, AI Automation with n8n & Business Workflows, and Google Workspace in English.',
    heroAlt: 'Shift logistics dispatch board with geometric route cards and amber delayed shipment notice flowing through a deduplication check shield',
    heroCaption: 'Shift Handover & Dedupe Guard • Hosur Operations Lab',
    contextHeading: 'Multi-Shift Supplier Coordination Across Hosur’s SIPCOT Corridor',
    scope: 'Town Industrial Belt (Hosur / SIPCOT) & District (Krishnagiri)',
    confidence: 'High',
    contextSummary: 'Across SIPCOT industrial parks in Hosur spanning EV, two-wheeler, and precision components under Krishnagiri’s manufacturing corridor, recurring polling scripts often spam duplicate delay notices whenever shifts hand over.',
    sources: [
      { label: 'SIPCOT Tamil Nadu Industrial Estates', url: 'https://sipcotweb.tn.gov.in/', date: 'Verified 2026-12-22', scope: 'State / Hosur Industrial Corridor' },
      { label: 'Krishnagiri District (Hosur Admin.)', url: 'https://krishnagiri.nic.in/', date: 'Verified 2026-12-22', scope: 'District' }
    ],
    decisionHeading: 'Choose Analytics Architecture vs Workflow Automation vs Team Collaboration',
    decisionIntro: 'Avoid automating dirty shift sheets first—pair clean shared handover columns with idempotent n8n alert keys.',
    coursesHeading: 'Hosur Manufacturing Ops Shortlist',
    courseDecisions: {
      'biz-productivity': {
        whoSuits: 'Shift leads and MIS analysts designing OTIF dashboards, supplier scorecards, and recurring KPI trackers.',
        skipIf: 'You exclusively want webhook/API automation scripts without BI dashboard design.',
        expectedPractice: 'Supplier SLA variance boards and handover scorecards.',
        tradeoff: '6-Month / 210-hr analytics & productivity track (INR 24,900, demo-eligible).'
      },
      'ai-automation-n8n': {
        whoSuits: 'Coordinators automating Google Sheet triggers, alert routing, and webhook deduplication in n8n.',
        skipIf: 'Your team has zero clean tabular input sheets or status definitions yet.',
        expectedPractice: 'Idempotent threshold monitors and structured webhook alerts.',
        tradeoff: 'Fast 8-Week / 64-hr workflow automation cert (INR 7,900).'
      },
      'google-workspace': {
        whoSuits: 'Coordinators standardizing multi-shift shared Sheets, data validation dropdowns, permissions, and shared drives.',
        skipIf: 'You already build cloud sheets with protected ranges comfortably.',
        expectedPractice: 'Protected shift-handover templates with zero accidental overwrites.',
        tradeoff: '5-Week / 40-hr cloud ops cert (INR 5,900).'
      }
    },
    exercise: {
      formatBadge: 'Worked Handover & Dedupe Alert Test',
      title: 'Delayed Supplier Handover Map & Duplicate-Alert Guard Test',
      intro: 'When Shift A hands off to Shift B and your delay check runs every 15 minutes, SHP-7721 (`45m late`) triggers duplicate alerts unless an alert-state key blocks re-firing.',
      starterDescription: 'Trace 3 chronological polling ticks over one mock delayed shipment (`alert_hash = shipment_id + tier`):',
      sampleTable: {
        headers: ['Poll Event (Mock)', 'Shipment ID', 'Delay (mins)', 'Composite Alert Key', 'Expected Dedupe Outcome'],
        rows: [
          ['EV-901 (Shift A 13:45)', 'SHP-7721', '45 mins (>30m Tier 1)', 'SHP-7721_STAGE1', 'SEND ALERT #1 & Log SHP-7721_STAGE1 sent timestamp'],
          ['EV-902 (Shift B 14:00)', 'SHP-7721', '50 mins (Still Tier 1)', 'SHP-7721_STAGE1', 'SUPPRESS — Key already notified; update row ETA silently'],
          ['EV-903 (Shift B 15:15)', 'SHP-7721', '125 mins (>120m Tier 2)', 'SHP-7721_ESCALATE', 'ESCALATE — Distinct key triggers supervisor alert once']
        ]
      },
      steps: [
        'Lock Google Sheet handover columns (`shipment_id`, `eta_delay_mins`, `last_notified_key`, `shift_owner`) via dropdown validation so free-text typos never bypass triggers.',
        'Generate deterministic composite key `{{shipment_id}}_{{delay >= 120 ? "ESCALATE" : "STAGE1"}}` inside an n8n Code/Set node.',
        'Compare incoming key against stored `last_notified_key`: branch ONLY when key changes, preventing repeated Tier 1 spam across shift handovers.'
      ],
      workedOutput: 'Across 3 poll cycles covering a worsening delay, ops leads receive exactly 2 purposeful alerts (1st Tier 1 notice at 13:45, 1st Escalation at 15:15) and zero duplicate noise at 14:00.',
      verificationCheck: 'Re-run EV-902 mock webhook twice in n8n test execution: assert outbound message branch count stays 0 while ETA log updates cleanly.',
      takeaway: 'Every reliable shift automation needs an explicit idempotency key—otherwise automation merely accelerates notification fatigue.',
      downloadUrl: '/downloads/exercises/hosur-shift-handover-alerts-sample.csv',
      downloadLabel: 'Download Shift Dedupe Test Rows (CSV)'
    },
    qna: [
      {
        question: 'Can plant supervisors in Hosur attend weekend or late-evening batches?',
        answer: 'Yes. Live Interactive Online batches run in weekday evening and weekend schedules in English with recorded replays. Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar.'
      },
      {
        question: 'What prerequisite helps before starting n8n Business Workflows?',
        answer: 'Basic comfort editing spreadsheets (rows, columns, formulas) and navigating cloud dashboards is plenty; zero prior programming degree is needed.'
      }
    ],
    pathway: {
      title: 'Explore Applied AI & Workflow Tracks',
      description: 'Compare n8n Business Workflows against broader automation and analytics pathways.',
      href: '/academies/ai/',
      ctaLabel: 'Visit AI Academy'
    }
  },

  tirunelveli: {
    layoutType: 'project_walkthrough',
    pageTitle: 'Live Online Full Stack, HTML/CSS & React Courses in Tirunelveli | Nova Skills',
    metaDescription: 'Learn Full Stack Foundation, HTML/CSS & React.js live online from Tirunelveli (Nellai). Includes a static vs interactive event page walkthrough with keyboard A11y test.',
    h1: 'Live Online Web Foundations, React & Full Stack Training for Tirunelveli',
    heroSubtitle: 'Master semantic HTML structure and accessible keyboard navigation BEFORE jumping straight into React state hooks from Tirunelveli.',
    firstScreenAnswer: 'College students and early coders in Tirunelveli (Nellai) can enrol live online in Full Stack Programming Foundation, HTML, CSS & Responsive Web Design, and React.js Frontend Development in English.',
    heroAlt: 'Responsive college club event interface card floating beside dark keyboard navigation focus ring illustration',
    heroCaption: 'Static to Accessible React Walkthrough • Tirunelveli',
    contextHeading: 'Engineering Colleges & IT SEZ Ecosystem Around Tirunelveli',
    scope: 'City (ELCOT Gangaikondan SEZ) & District Higher Education',
    confidence: 'Medium',
    contextSummary: 'Known across Tamil Nadu’s southern educational belt alongside ELCOT’s Gangaikondan IT SEZ, graduates frequently rush into React frameworks while skipping basic HTML landmarks and `<button>` keyboard semantics that break automated accessibility audits.',
    sources: [
      { label: 'ELCOT – Electronics Corporation of Tamil Nadu (Tirunelveli SEZ)', url: 'https://elcot.in/', date: 'Verified 2026-12-22', scope: 'State / City SEZ' },
      { label: 'Tirunelveli District Administration', url: 'https://tirunelveli.nic.in/', date: 'Verified 2026-12-22', scope: 'District' }
    ],
    decisionHeading: 'Build Semantic HTML/CSS Muscle First—Or Enrol Integrated Full Stack',
    decisionIntro: 'Pick HTML/CSS alone if you need crisp layout speed in 6 weeks, or start Full Stack Foundation if you want a structured 6-month coding career roadmap.',
    coursesHeading: 'Tirunelveli Frontend & Coding Shortlist',
    courseDecisions: {
      'fullstack-foundation': {
        whoSuits: 'Absolute beginners seeking a cohesive 6-month sequence from HTML/CSS and JS through Node/databases.',
        skipIf: 'You already know JS/Git and strictly want a standalone 8-week React boost.',
        expectedPractice: 'End-to-end responsive frontend apps linked to backend databases.',
        tradeoff: 'Complete 6-Month / 240-hr career foundation (INR 29,999, demo-eligible).'
      },
      'html-css': {
        whoSuits: 'First-time coders mastering Flexbox, Grid, responsive breakpoints, contrast, and semantic HTML landmarks cleanly.',
        skipIf: 'You already ship clean mobile CSS grids without layout hacks.',
        expectedPractice: 'Multi-section accessible responsive pages built without heavy libraries.',
        tradeoff: 'Affordable 6-Week / 48-hr starter sprint (INR 6,900).'
      },
      'react-cert': {
        whoSuits: 'HTML/JS learners upgrading into reusable UI state, controlled forms, and client-side filtering.',
        skipIf: 'You have not mastered JavaScript DOM events, map/filter arrays, or responsive CSS.',
        expectedPractice: 'Interactive stateful apps built with keyboard-safe custom components.',
        tradeoff: '8-Week / 64-hr specialized React cert (INR 10,900).'
      }
    },
    exercise: {
      formatBadge: 'Static vs Interactive Accessibility Walkthrough',
      title: 'College Club Event Page: Static Semantic HTML -> Interactive Filter + Keyboard A11y Test',
      intro: 'Many beginner club sites attach `onclick` onto bare `<div>` boxes—making registration completely unreachable via `Tab` key. Compare the static baseline and interactive upgrade below.',
      starterDescription: 'Inspect the two progressive steps building a clean coding-club workshop card:',
      sampleTable: {
        headers: ['Feature Aspect', 'Version 1: Clean Semantic Static HTML', 'Version 2: Accessible Interactive State'],
        rows: [
          ['Event Card Element', '`<article><h3>Workshop</h3><time>...</time></article>`', 'Toggles RSVP/Saved count cleanly via native `<button aria-pressed="false">`'],
          ['Department Filter', 'Static anchor links `#coding`, `#robotics`', '`<button>` filter group announcing visible card count via `aria-live="polite"`'],
          ['Registration Modal / Panel', 'Links directly to visible schedule section', 'Closes cleanly on `Escape` and restores focus back to trigger button'],
          ['Keyboard Pitfall Fixed', 'Zero clickable `<div>` or `<span>` traps', 'High-contrast `outline: 3px solid #0599a8` visible via `:focus-visible`']
        ]
      },
      steps: [
        'Build the page FIRST without JavaScript: ensure all cards, timings, and registration headings read logically top-to-bottom at 360px width.',
        'Upgrade event filter buttons using native `<button type="button">` tags—NEVER `<div onclick="...">`.',
        'Test strictly by unplugging or ignoring your mouse: press `Tab` across filters, toggle one workshop RSVP with `Enter`/`Space`, open details panel, and press `Escape`.'
      ],
      workedOutput: 'An interactive event explorer where every filter chip and RSVP card highlights visibly on keyboard focus, screen readers announce updated filter totals (`Showing 2 Coding workshops`), and zero content hides behind broken JS.',
      verificationCheck: 'Run Lighthouse Accessibility audit locally and perform 100%-keyboard-only Tab sweep from skip-link to footer: confirm zero unreachable controls and zero clipped outlines.',
      takeaway: 'Every great React UI rests on standard native HTML buttons, forms, and landmarks—accessibility breaks only when developers invent `<div class="btn">` shortcuts.',
      downloadUrl: '',
      downloadLabel: ''
    },
    qna: [
      {
        question: 'Can engineering students in Tirunelveli join live evening batches after college hours?',
        answer: 'Yes. Flexible weekday evening and weekend online classes run in English with mentor reviews and archived recordings. Nova Skills has no physical branch in Tirunelveli (Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar).'
      },
      {
        question: 'Do I need any prior coding background to take HTML, CSS & Responsive Web Design?',
        answer: 'None at all—basic file handling and browser comfort on an 8GB RAM laptop are enough to start Version 1 semantic layouts on Day 1.'
      }
    ],
    pathway: {
      title: 'See Full Programming & Web Development Tracks',
      description: 'Compare Full Stack Foundation, React, Python, and AI-Assisted Full Stack pathways.',
      href: '/academies/programming/',
      ctaLabel: 'Explore Programming Academy'
    }
  }
};
