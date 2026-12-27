import bcrypt from 'bcryptjs';
import { PrismaClient, MatchStatus, Role } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@12345';
  const adminName = process.env.ADMIN_NAME || 'Krikbuzz Admin';

  const adminHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail.toLowerCase() },
    update: {},
    create: {
      name: adminName,
      email: adminEmail.toLowerCase(),
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });

  const demoFanHash = await bcrypt.hash('Fan@12345', 10);
  await prisma.user.upsert({
    where: { email: 'arjun@krikbuzz.live' },
    update: {},
    create: {
      name: 'Arjun Mehta',
      email: 'arjun@krikbuzz.live',
      passwordHash: demoFanHash,
      role: Role.FAN,
    },
  });

  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      name: 'India vs Australia — 1st T20I',
      series: 'Krikbuzz Champions T20 Series',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T20',
      teamA: 'INDIA',
      teamAShort: 'IND',
      teamB: 'AUSTRALIA',
      teamBShort: 'AUS',
      oversLimit: 20,
      status: MatchStatus.LIVE,
      currentInnings: 1,
      battingFirst: 'A',
      startTime: new Date(),
    },
  });

  await prisma.match.upsert({
    where: { id: 'eng-sa-2026' },
    update: {},
    create: {
      id: 'eng-sa-2026',
      name: 'England vs South Africa — 2nd T20I',
      series: 'Krikbuzz Global T20 Tour',
      venue: "Lord's, London",
      format: 'T20',
      teamA: 'ENGLAND',
      teamAShort: 'ENG',
      teamB: 'SOUTH AFRICA',
      teamBShort: 'RSA',
      oversLimit: 20,
      status: MatchStatus.UPCOMING,
      currentInnings: 1,
      battingFirst: 'A',
      startTime: new Date(Date.now() + 3600 * 1000 * 5),
    },
  });

  await prisma.match.upsert({
    where: { id: 'nz-pak-2026' },
    update: {},
    create: {
      id: 'nz-pak-2026',
      name: 'New Zealand vs Pakistan — 3rd T20I',
      series: 'Pacific Tri-Nation Cup',
      venue: 'Eden Park, Auckland',
      format: 'T20',
      teamA: 'NEW ZEALAND',
      teamAShort: 'NZ',
      teamB: 'PAKISTAN',
      teamBShort: 'PAK',
      oversLimit: 20,
      status: MatchStatus.UPCOMING,
      currentInnings: 1,
      battingFirst: 'A',
      startTime: new Date(Date.now() + 3600 * 1000 * 24),
    },
  });

  await prisma.match.upsert({
    where: { id: 'ind-eng-final' },
    update: {},
    create: {
      id: 'ind-eng-final',
      name: 'India vs England — Final',
      series: 'Champions Trophy 2026',
      venue: 'Narendra Modi Stadium, Ahmedabad',
      format: 'T20',
      teamA: 'INDIA',
      teamAShort: 'IND',
      teamB: 'ENGLAND',
      teamBShort: 'ENG',
      oversLimit: 20,
      status: MatchStatus.COMPLETED,
      currentInnings: 2,
      battingFirst: 'A',
      targetScore: 185,
      resultSummary: 'INDIA won by 14 runs',
      startTime: new Date(Date.now() - 3600 * 1000 * 18),
    },
  });

  console.log('Seed completed.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
