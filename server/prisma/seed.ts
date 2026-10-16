import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

const OWNER_ID = '0199d0db-0000-7000-8000-000000000001';
const MEMBER_ID = '0199d0db-0000-7000-8000-000000000002';
const GROUP_ID = '0199d0db-0000-7000-8000-000000000010';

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
  await prisma.group.upsert({
    where: { id: GROUP_ID },
    update: {},
    create: { id: GROUP_ID, name: 'Nhóm học thử nghiệm', ownerId: OWNER_ID }
  });
  await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId: GROUP_ID, userId: OWNER_ID } },
    update: { role: 'OWNER' },
    create: { groupId: GROUP_ID, userId: OWNER_ID, role: 'OWNER' }
  });
  await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId: GROUP_ID, userId: MEMBER_ID } },
    update: {},
    create: { groupId: GROUP_ID, userId: MEMBER_ID, role: 'MEMBER' }
  });
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed', error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
