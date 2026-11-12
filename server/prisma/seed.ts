import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

const OWNER_ID = '0199d0db-0000-7000-8000-000000000001';
const MEMBER_ID = '0199d0db-0000-7000-8000-000000000002';

async function seed(): Promise<void> {
  const passwordHash = await hash('StudySnapDev123!', 12);

  await prisma.user.upsert({
    where: { id: OWNER_ID },
    update: {},
    create: {
      id: OWNER_ID,
      email: 'owner@studysnap.local',
      displayName: 'StudySnap Owner',
      passwordHash
    }
  });
  await prisma.user.upsert({
    where: { id: MEMBER_ID },
    update: {},
    create: {
      id: MEMBER_ID,
      email: 'member@studysnap.local',
      displayName: 'StudySnap Member',
      passwordHash
    }
  });
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed', error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
