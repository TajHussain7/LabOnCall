import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/auth.js';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Lab on Call database...');

  // 1. Super Admin
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@laboncall.pk').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeImmediately123!';
  const adminName = process.env.SEED_ADMIN_NAME ?? 'Sana Ahmed';

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      fullName: adminName,
      phone: '+923001234567',
      passwordHash: await hashPassword(adminPassword),
      role: 'super_admin',
      isActive: true,
    },
  });

  // 2. Settings (05-Database.md §6)
  const settingsData: Array<{ key: string; value: object | number | boolean }> = [
    {
      key: 'business',
      value: {
        name: 'Lab on Call',
        tagline: 'Your lab, at your door.',
        phone: '+9242111522662',
        phoneDisplay: '042 111 522 662',
        whatsapp: '+923001234567',
        whatsappDisplay: '+92 300 1234567',
        email: 'care@laboncall.pk',
        address: 'Gulberg III, Lahore, Pakistan',
        hours: 'Mon–Sun 7:00 AM – 10:00 PM',
      },
    },
    {
      key: 'booking_rules',
      value: {
        min_lead_hours: 3,
        max_days_ahead: 30,
        same_day_cutoff: '17:00',
        max_items: 20,
        max_patients: 8,
      },
    },
    { key: 'fees', value: { default_collection_fee: 0 } },
    { key: 'confirmation_target_minutes', value: 15 },
    { key: 'otp_required', value: false },
    {
      key: 'announcement',
      value: {
        text: 'Free home sample collection across Lahore · Same-day reports for routine blood tests',
        ctaLabel: 'Browse tests',
        url: '/tests',
        is_active: true,
      },
    },
    { key: 'social', value: { facebook: '', instagram: '', youtube: '' } },
    { key: 'analytics', value: { enabled: false } },
  ];

  for (const s of settingsData) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: { key: s.key, value: s.value },
    });
  }

  // 3. 18 Lahore Areas
  const areaNames = [
    'DHA (Defence Housing Authority)',
    'Gulberg',
    'Model Town',
    'Johar Town',
    'Faisal Town',
    'Wapda Town',
    'Bahria Town',
    'Iqbal Town',
    'Garden Town',
    'Cantt',
    'Shadman',
    'Samanabad',
    'Township',
    'Valencia',
    'Raiwind Road',
    'Ferozepur Road',
    'Mall Road / Central Lahore',
    'Walled City',
  ];

  for (let i = 0; i < areaNames.length; i++) {
    await prisma.area.upsert({
      where: { name: areaNames[i] },
      update: { sortOrder: i + 1 },
      create: { name: areaNames[i], extraFee: 0, isActive: true, sortOrder: i + 1 },
    });
  }

  // 4. Weekly Slot Templates (7 days x 5 slots, capacity 6)
  const slotWindows = [
    ['08:00', '10:00'],
    ['10:00', '12:00'],
    ['12:00', '14:00'],
    ['16:00', '18:00'],
    ['18:00', '20:00'],
  ];

  for (let dow = 0; dow <= 6; dow++) {
    for (const [start, end] of slotWindows) {
      const startTime = new Date(`1970-01-01T${start}:00.000Z`);
      const endTime = new Date(`1970-01-01T${end}:00.000Z`);
      await prisma.slotTemplate.upsert({
        where: { dayOfWeek_startTime_endTime: { dayOfWeek: dow, startTime, endTime } },
        update: {},
        create: { dayOfWeek: dow, startTime, endTime, capacity: 6, isActive: true },
      });
    }
  }

  // 5. Categories
  const categorySeeds = [
    { slug: 'routine-blood', name: 'Routine Blood', icon: 'science', description: 'CBC, Liver, Kidney & 80+ individual blood tests', sortOrder: 1 },
    { slug: 'diabetes', name: 'Diabetes & Sugar', icon: 'bloodtype', description: 'HbA1c, Fasting Glucose & insulin screening', sortOrder: 2 },
    { slug: 'vitamins-thyroid', name: 'Vitamins & Thyroid', icon: 'wb_sunny', description: 'Vitamin D, B12, TSH & complete thyroid panel', sortOrder: 3 },
    { slug: 'heart-lipids', name: 'Heart & Lipids', icon: 'favorite', description: 'Lipid Profile, Cholesterol & cardiac risk markers', sortOrder: 4 },
  ];

  const categoriesBySlug = new Map<string, bigint>();
  for (const c of categorySeeds) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, icon: c.icon, description: c.description, sortOrder: c.sortOrder },
      create: { ...c, isActive: true },
    });
    categoriesBySlug.set(c.slug, row.id);
  }

  // 6. Services
  const serviceSeeds = [
    {
      slug: 'hba1c-sugar-average-test',
      categorySlug: 'diabetes',
      name: 'HbA1c (Sugar Average Test)',
      shortDescription: '3-month blood sugar average. Blood sample · No fasting required · Report in 12 hrs.',
      description: 'Unlike a single finger-prick or fasting glucose test that reflects only one moment, HbA1c measures the percentage of haemoglobin coated with sugar. This gives your doctor a reliable picture of your 90-day glucose control.',
      sampleType: 'Blood (EDTA)',
      preparation: 'No fasting is required—you may eat and drink normally before your collector arrives. Continue your regular medications unless your doctor advised otherwise.',
      turnaroundText: 'Within 12 hours',
      price: 1450,
      compareAtPrice: 1800,
      keywords: ['sugar', 'diabetes', 'hba1c', 'a1c', 'glucose'],
      isFeatured: true,
      sortOrder: 1,
    },
    {
      slug: 'cbc-complete-blood-count',
      categorySlug: 'routine-blood',
      name: 'CBC (Complete Blood Count)',
      shortDescription: 'Checks haemoglobin, white cells, and platelets. Blood sample · No fasting · Same-day report.',
      description: 'A complete blood count evaluates overall health and screens for anaemia, infection, and blood platelet disorders.',
      sampleType: 'Blood (EDTA)',
      preparation: 'No fasting required. Drink plenty of water before collection.',
      turnaroundText: 'Same day (6–8 hrs)',
      price: 850,
      compareAtPrice: 1000,
      keywords: ['cbc', 'blood', 'hb', 'haemoglobin', 'platelets', 'dengue'],
      isFeatured: true,
      sortOrder: 2,
    },
    {
      slug: 'lipid-profile-cholesterol-panel',
      categorySlug: 'heart-lipids',
      name: 'Lipid Profile (Cholesterol Panel)',
      shortDescription: 'Total cholesterol, HDL, LDL & triglycerides. Fast for 10–12 hours (water is fine) · Same day.',
      description: 'Measures total cholesterol, good (HDL) cholesterol, bad (LDL) cholesterol, and triglycerides to assess heart health.',
      sampleType: 'Blood (Serum)',
      preparation: 'Fast for 10–12 hours before sample collection. Water is fine.',
      turnaroundText: 'Same day',
      price: 1950,
      compareAtPrice: 2400,
      keywords: ['cholesterol', 'lipid', 'heart', 'triglycerides', 'hdl', 'ldl'],
      isFeatured: true,
      sortOrder: 3,
    },
    {
      slug: 'vitamin-d-25-oh-total',
      categorySlug: 'vitamins-thyroid',
      name: 'Vitamin D (25-OH Total)',
      shortDescription: 'Checks bone & immunity vitamin D levels. Blood · No fasting · 24 hrs.',
      description: 'Assesses Vitamin D deficiency linked to bone fatigue, muscle aches, and low immunity.',
      sampleType: 'Blood (Serum)',
      preparation: 'No fasting required.',
      turnaroundText: '24 hours',
      price: 2800,
      compareAtPrice: 3300,
      keywords: ['vitamin d', 'vit d', 'bones', 'fatigue'],
      isFeatured: false,
      sortOrder: 4,
    },
    {
      slug: 'tsh-thyroid-stimulating-hormone',
      categorySlug: 'vitamins-thyroid',
      name: 'TSH (Thyroid Stimulating Hormone)',
      shortDescription: 'Primary thyroid screening test. Blood · No fasting · Same day.',
      description: 'Screens for hypothyroidism and hyperthyroidism by measuring pituitary TSH levels.',
      sampleType: 'Blood (Serum)',
      preparation: 'No fasting required. Preferably morning sample.',
      turnaroundText: 'Same day',
      price: 1650,
      compareAtPrice: null,
      keywords: ['tsh', 'thyroid', 'hormone'],
      isFeatured: false,
      sortOrder: 5,
    },
    {
      slug: 'fasting-blood-glucose',
      categorySlug: 'diabetes',
      name: 'Fasting Blood Glucose',
      shortDescription: 'Checks fasting blood sugar level. Blood · 8–10 hr fast · Same day.',
      description: 'Measures blood sugar after an overnight fast to screen for diabetes or pre-diabetes.',
      sampleType: 'Blood (Fluoride)',
      preparation: 'Fast for 8–10 hours. Water is fine.',
      turnaroundText: 'Same day (4–6 hrs)',
      price: 450,
      compareAtPrice: null,
      keywords: ['sugar', 'glucose', 'fbs', 'fasting'],
      isFeatured: false,
      sortOrder: 6,
    },
    {
      slug: 'lft-liver-function-test',
      categorySlug: 'routine-blood',
      name: 'LFT (Liver Function Test)',
      shortDescription: 'Bilirubin, SGPT/ALT, SGOT & alkaline phosphatase. Blood · No fasting · Same day.',
      description: 'Evaluates liver health, enzymes, and bilirubin levels.',
      sampleType: 'Blood (Serum)',
      preparation: 'No strict fasting required.',
      turnaroundText: 'Same day',
      price: 1350,
      compareAtPrice: 1600,
      keywords: ['lft', 'liver', 'sgpt', 'bilirubin', 'jaundice'],
      isFeatured: false,
      sortOrder: 7,
    },
    {
      slug: 'rft-kidney-function-test',
      categorySlug: 'routine-blood',
      name: 'RFT (Kidney Function Test)',
      shortDescription: 'Urea, Creatinine & Uric Acid screening. Blood · No fasting · Same day.',
      description: 'Checks kidney filtration efficiency through serum creatinine, blood urea, and electrolytes.',
      sampleType: 'Blood (Serum)',
      preparation: 'No fasting required.',
      turnaroundText: 'Same day',
      price: 1350,
      compareAtPrice: 1600,
      keywords: ['rft', 'kidney', 'creatinine', 'urea', 'renal'],
      isFeatured: false,
      sortOrder: 8,
    },
    {
      slug: 'urine-routine-examination',
      categorySlug: 'routine-blood',
      name: 'Urine Routine Exam (Urine RE)',
      shortDescription: 'Screens for urinary infection, sugar, and kidney markers. Urine · Same day.',
      description: 'Complete physical, chemical, and microscopic examination of a mid-stream urine sample.',
      sampleType: 'Urine',
      preparation: 'Collect mid-stream morning sample in provided sterile container.',
      turnaroundText: 'Same day',
      price: 600,
      compareAtPrice: null,
      keywords: ['urine', 'uti', 'infection'],
      isFeatured: false,
      sortOrder: 9,
    },
  ];

  const servicesBySlug = new Map<string, bigint>();
  for (const s of serviceSeeds) {
    const categoryId = categoriesBySlug.get(s.categorySlug)!;
    const { categorySlug: _c, ...rest } = s;
    const row = await prisma.service.upsert({
      where: { slug: s.slug },
      update: { ...rest, categoryId },
      create: { ...rest, categoryId, isActive: true },
    });
    servicesBySlug.set(s.slug, row.id);
  }

  // 7. Packages
  const packageSeeds = [
    {
      slug: 'full-body-wellness-check',
      name: 'Full Body Wellness Check',
      shortDescription: 'Ideal annual screening covering blood count, liver, kidney, cholesterol, and 3-month sugar average.',
      price: 5500,
      isFeatured: true,
      sortOrder: 1,
      serviceSlugs: [
        'cbc-complete-blood-count',
        'hba1c-sugar-average-test',
        'lipid-profile-cholesterol-panel',
        'lft-liver-function-test',
        'rft-kidney-function-test',
        'urine-routine-examination',
      ],
    },
    {
      slug: 'senior-citizen-care-package',
      name: 'Senior Citizen Care Package',
      shortDescription: 'Designed for parents 55+—adds Vitamin D and Thyroid (TSH) to core organ checks.',
      price: 7900,
      isFeatured: true,
      sortOrder: 2,
      serviceSlugs: [
        'cbc-complete-blood-count',
        'hba1c-sugar-average-test',
        'lipid-profile-cholesterol-panel',
        'lft-liver-function-test',
        'rft-kidney-function-test',
        'vitamin-d-25-oh-total',
        'tsh-thyroid-stimulating-hormone',
      ],
    },
  ];

  for (const pkg of packageSeeds) {
    const { serviceSlugs, ...rest } = pkg;
    const createdPkg = await prisma.package.upsert({
      where: { slug: pkg.slug },
      update: rest,
      create: { ...rest, isActive: true },
    });
    for (let i = 0; i < serviceSlugs.length; i++) {
      const sid = servicesBySlug.get(serviceSlugs[i]);
      if (sid) {
        await prisma.packageItem.upsert({
          where: { packageId_serviceId: { packageId: createdPkg.id, serviceId: sid } },
          update: { sortOrder: i },
          create: { packageId: createdPkg.id, serviceId: sid, sortOrder: i },
        });
      }
    }
  }

  // 8. Collectors
  const collectorSeeds = [
    { fullName: 'Hamza Ali', phone: '+923015550192' },
    { fullName: 'Bilal Raza', phone: '+923224440188' },
    { fullName: 'Usman Tariq', phone: '+923334448811' },
  ];
  for (const col of collectorSeeds) {
    const existing = await prisma.collector.findFirst({ where: { phone: col.phone } });
    if (!existing) {
      await prisma.collector.create({ data: { ...col, isActive: true } });
    }
  }

  // 9. Content: Banners, How It Works, Trust Points, Testimonials, FAQs, Pages, Templates
  if ((await prisma.banner.count()) === 0) {
    await prisma.banner.create({
      data: {
        title: 'Lab tests at your doorstep in Lahore.',
        subtitle: 'Book blood tests and health packages in under three minutes—no account required. Our trained collector visits your home and sends verified reports to your phone.',
        buttonLabel: 'Book a home visit',
        buttonUrl: '/tests',
        isActive: true,
        sortOrder: 1,
      },
    });
  }

  if ((await prisma.contentItem.count()) === 0) {
    await prisma.contentItem.createMany({
      data: [
        { groupKey: 'how_step', title: 'Pick your tests', body: 'Add tests or packages to your basket and choose your Lahore area and time slot.', sortOrder: 1 },
        { groupKey: 'how_step', title: 'We call in 15 mins', body: 'Our Lahore support team calls or WhatsApps to confirm your address and fasting notes.', sortOrder: 2 },
        { groupKey: 'how_step', title: 'Collector visits home', body: 'A trained phlebotomist arrives with sealed single-use kits and collects payment at the door.', sortOrder: 3 },
        { groupKey: 'how_step', title: 'Get your report', body: 'Receive your verified PDF report on WhatsApp and email—most routine tests the same evening.', sortOrder: 4 },
        { groupKey: 'trust_point', icon: 'home_health', title: 'Free Lahore Collection', body: 'Rs. 0 visit fee across DHA, Gulberg, Model Town, Johar Town & 14+ areas.', sortOrder: 1 },
        { groupKey: 'trust_point', icon: 'support_agent', title: '15-Min Call Confirmation', body: 'A real coordinator in Lahore confirms every booking before a collector is dispatched.', sortOrder: 2 },
        { groupKey: 'trust_point', icon: 'schedule', title: 'Same-Day Turnaround', body: 'Temperature-controlled sample transport ensures fast, accurate lab processing.', sortOrder: 3 },
        { groupKey: 'trust_point', icon: 'payments', title: 'Pay at Your Door', body: 'Pay in cash or mobile wallet when your sample is collected—no online card needed.', sortOrder: 4 },
      ],
    });
  }

  if ((await prisma.testimonial.count()) === 0) {
    await prisma.testimonial.createMany({
      data: [
        {
          authorName: 'Ayesha Tariq',
          areaLabel: 'DHA Phase 5 · 02 Dec 2026',
          body: 'Booked the Senior Care package for my father in DHA Phase 5. The collector arrived right at 8:15 AM and we got the PDF on WhatsApp before dinner.',
          rating: 5,
          source: 'Direct',
          isApproved: true,
          sortOrder: 1,
        },
        {
          authorName: 'Bilal Mahmood',
          areaLabel: 'Johar Town · 28 Nov 2026',
          body: 'No sign-up, clear PKR prices, and someone actually called within ten minutes to confirm fasting instructions. Very reassuring service.',
          rating: 5,
          source: 'Google',
          isApproved: true,
          sortOrder: 2,
        },
        {
          authorName: 'Sadia Kamran',
          areaLabel: 'Gulberg III · 19 Nov 2026',
          body: "Used Lab on Call twice for my mother's HbA1c and thyroid tests in Gulberg. Gentle phlebotomist and zero hassle.",
          rating: 5,
          source: 'Direct',
          isApproved: true,
          sortOrder: 3,
        },
      ],
    });
  }

  if ((await prisma.faq.count()) === 0) {
    await prisma.faq.createMany({
      data: [
        {
          question: 'Is home sample collection free in Lahore?',
          answer: 'Yes. Home collection is Rs. 0 across all active Lahore neighbourhoods including DHA, Gulberg, Model Town, Johar Town, Cantt, and Bahria Town.',
          groupKey: 'general',
          sortOrder: 1,
        },
        {
          question: 'Do I need to pay online when booking?',
          answer: 'No. You pay in cash or via mobile wallet when our collector visits your home.',
          groupKey: 'general',
          sortOrder: 2,
        },
        {
          question: 'How long does it take to get my lab report?',
          answer: 'Most routine blood tests like CBC, HbA1c, and Lipid Profile are ready the same evening. We send your digital PDF via WhatsApp and email as soon as it is verified.',
          groupKey: 'general',
          sortOrder: 3,
        },
        {
          question: 'Can I book tests for my parents or multiple family members?',
          answer: "Yes. One booking can include up to 8 family members at the same Lahore address, with each person's tests clearly labelled.",
          groupKey: 'general',
          sortOrder: 4,
        },
      ],
    });
  }

  const staticPages = [
    { slug: 'about', title: 'About Lab on Call Lahore', body: 'Lab on Call brings verified diagnostic lab testing to homes across Lahore. Our trained phlebotomists use sealed single-use collection kits and temperature-controlled transport so families and senior citizens never have to wait in clinic queues.' },
    { slug: 'contact', title: 'Contact Lab on Call Lahore', body: 'Call us daily from 7:00 AM to 10:00 PM at +92 42 111 522 662 or WhatsApp +92 300 1234567. Serving all major Lahore neighbourhoods.' },
    { slug: 'privacy', title: 'Privacy Policy', body: 'We collect only the personal and patient details needed to perform home sample collection and deliver your diagnostic report. Prescriptions and patient records are stored privately and never shared with third parties.' },
    { slug: 'terms', title: 'Terms of Service', body: 'Home sample collection is available within active Lahore service areas. All prices are shown in whole PKR and confirmed before sample collection.' },
    { slug: 'refund-cancellation', title: 'Cancellation & Refund Policy', body: 'You may reschedule or cancel free of charge any time before the collector is dispatched. Once a collector is on the way, please call our support line immediately.' },
  ];

  for (const p of staticPages) {
    await prisma.page.upsert({
      where: { slug: p.slug },
      update: {},
      create: { ...p, isPublished: true },
    });
  }

  const templates = [
    { key: 'booking_received', channel: 'whatsapp' as const, body: 'Salam {name}, your Lab on Call booking {reference} for {date} ({slot}) is received. Total: {total}. Prep: {preparation}', triggersOn: null },
    { key: 'booking_confirmed', channel: 'whatsapp' as const, body: 'Salam {name}, your booking {reference} is confirmed for {date} ({slot}). Our collector will visit your Lahore address.', triggersOn: 'confirmed' as const },
    { key: 'booking_cancelled', channel: 'whatsapp' as const, body: 'Salam {name}, your Lab on Call booking {reference} has been cancelled. Call 042 111 522 662 if you need help.', triggersOn: 'cancelled' as const },
  ];

  for (const t of templates) {
    await prisma.notificationTemplate.upsert({
      where: { key_channel_language: { key: t.key, channel: t.channel, language: 'en' } },
      update: {},
      create: { ...t, language: 'en', isActive: true },
    });
  }

  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
