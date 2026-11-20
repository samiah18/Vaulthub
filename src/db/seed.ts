import { getDb, isCloudSqlConfigured, schema } from './index.ts';
import { eq } from 'drizzle-orm';
import { encryptDocument, hashPassword } from '../utils/crypto.ts';

export async function seedCloudSqlDatabase() {
  if (!isCloudSqlConfigured()) {
    console.log('[Seed] Cloud SQL is not configured in environment, skipping seed.');
    return;
  }

  const db = getDb();

  try {
    const neilPassword = process.env.VAULTHUB_NEIL_DEMO_PASSWORD;
const sophiaPassword = process.env.VAULTHUB_SOPHIA_DEMO_PASSWORD;

if (!neilPassword || !sophiaPassword) {
  console.error(
    '[Seed] Demo passwords are not configured. Skipping database seed.'
  );
  return;
}

const neilPasswordHash = hashPassword(neilPassword);
const sophiaPasswordHash = hashPassword(sophiaPassword);

    // 1. Check & Seed / Update Neil Mayo Tormis
    const existingNeil = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.studentId, '2023-01894-MN'));

    let neilId: number;

    if (existingNeil.length === 0) {
      console.log('[Seed] Seeding Neil Mayo Tormis into Cloud SQL...');
      const inserted = await db
        .insert(schema.users)
        .values({
          uid: 'usr-882194',
          studentId: '2023-01894-MN',
          fullName: 'Neil Mayo Tormis',
          email: 'tormisneilmayo@gmail.com',
          passwordHash: neilPasswordHash.hashHex,
          passwordSalt: neilPasswordHash.saltHex,
          degreeProgram: 'BS Information Technology',
          academicYear: '4th Year - Senior',
          storageQuotaBytes: 524288000,
          avatarInitials: 'NT',
        })
        .returning();
      neilId = inserted[0].id;
    } else {
      neilId = existingNeil[0].id;
      // Ensure password hash & salt are populated
      // Do not automatically assign a password to an existing account.
// Accounts with missing credentials must be repaired through a
// controlled account-recovery or administrative process.
if (!existingNeil[0].passwordHash || !existingNeil[0].passwordSalt) {
  console.error(
    '[Seed] Neil demo account has incomplete credentials. Manual repair is required.'
  );
}
    }

    // 2. Check & Seed / Update Sophia Elena Rivera
    const existingSophia = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.studentId, '2024-00431-CS'));

    if (existingSophia.length === 0) {
      console.log('[Seed] Seeding Sophia Elena Rivera into Cloud SQL...');
      await db.insert(schema.users).values({
        uid: 'usr-441920',
        studentId: '2024-00431-CS',
        fullName: 'Sophia Elena Rivera',
        email: 'sophia.rivera@univ.edu',
        passwordHash: sophiaPasswordHash.hashHex,
        passwordSalt: sophiaPasswordHash.saltHex,
        degreeProgram: 'BS Computer Science',
        academicYear: '3rd Year - Junior',
        storageQuotaBytes: 524288000,
        avatarInitials: 'SR',
      });
    } else {
      // Do not automatically assign a password to an existing account.
if (!existingSophia[0].passwordHash || !existingSophia[0].passwordSalt) {
  console.error(
    '[Seed] Sophia demo account has incomplete credentials. Manual repair is required.'
  );
}
    }

    // 3. Official Sample Academic Documents
    const sampleDocuments = [
      {
        id: 'doc-001',
        title: 'Official Transcript of Records (OTR) - 3rd Year',
        category: 'Transcripts',
        fileName: 'TOR_3rdYear_Official_Sealed.pdf',
        fileType: 'application/pdf',
        uploadDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
        isStarred: true,
        issuingAuthority: 'Office of the University Registrar',
        academicYear: '2025-2026',
        status: 'Encrypted',
        description: 'Official digital copy of academic grades with registrar security dry seal verification.',
      },
      {
        id: 'doc-002',
        title: "Dean's Lister Award Certificate - Academic Year 2024-2025",
        category: 'Certificates',
        fileName: 'Deans_Lister_Certificate_AY2024_2025.pdf',
        fileType: 'application/pdf',
        uploadDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 12).toISOString(),
        isStarred: true,
        issuingAuthority: 'College of Computer and Information Sciences',
        academicYear: '2024-2025',
        status: 'Encrypted',
        description: 'Recognition for academic excellence maintaining a GPA higher than 1.45.',
      },
      {
        id: 'doc-003',
        title: 'Software Engineer & Full-Stack Developer Curriculum Vitae',
        category: 'Resumes',
        fileName: 'Neil_Mayo_Tormis_FullStack_Resume_2026.pdf',
        fileType: 'application/pdf',
        uploadDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 18).toISOString(),
        isStarred: false,
        issuingAuthority: 'Career Placement & Industry Relations',
        academicYear: '2025-2026',
        status: 'Encrypted',
        description: 'Curated technical resume highlighting Cloud SQL, AES-256, React, and TypeScript projects.',
      },
      {
        id: 'doc-004',
        title: 'Institutional RFID Student Identification Badge',
        category: 'Identification Cards',
        fileName: 'Student_ID_SmartCard_Front_Back.pdf',
        fileType: 'application/pdf',
        uploadDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 45).toISOString(),
        isStarred: false,
        issuingAuthority: 'University Security & Identification Bureau',
        academicYear: '2023-2027',
        status: 'Encrypted',
        description: 'Scanned verified student card with integrated MIFARE smart chip encoding.',
      },
      {
        id: 'doc-005',
        title: 'Comprehensive University Academic & Financial Clearance',
        category: 'Clearances',
        fileName: 'Final_University_Clearance_4thYear.pdf',
        fileType: 'application/pdf',
        uploadDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 60).toISOString(),
        isStarred: false,
        issuingAuthority: 'Student Affairs and Services Guidance Office',
        academicYear: '2025-2026',
        status: 'Encrypted',
        description: 'Verified multi-signatory clearance: Library, Laboratory, Accounting, ROTC, Registrar.',
      },
      {
        id: 'doc-006',
        title: 'AWS Certified Cloud Solutions Architect Candidate Certificate',
        category: 'Certificates',
        fileName: 'Cloud_Architecture_Professional_Cert.pdf',
        fileType: 'application/pdf',
        uploadDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 75).toISOString(),
        isStarred: false,
        issuingAuthority: 'AWS Cloud Academy Partner Program',
        academicYear: '2024-2025',
        status: 'Encrypted',
        description: 'Certification validating skills in cloud database high-availability, encryption at rest, and serverless architectures.',
      },
    ];

    // Seed or synchronize each document with unified AES-256-GCM cipher payload
    for (const doc of sampleDocuments) {

const sampleContent =
  `VAULTHUB ACADEMIC DOCUMENT REPOSITORY\n` +
  `Document: ${doc.title}\n` +
  `Category: ${doc.category}\n` +
  `Issuing Authority: ${doc.issuingAuthority}\n` +
  `Academic Period: ${doc.academicYear || 'Current'}\n` +
  `Security Classification: Encrypted at Rest (AES-256-GCM)\n` +
  `Integrity Status: Verified`;

const encrypted = encryptDocument(Buffer.from(sampleContent, 'utf-8'));

      const existing = await db
        .select()
        .from(schema.vaultDocuments)
        .where(eq(schema.vaultDocuments.id, doc.id));

      if (existing.length === 0) {
        await db.insert(schema.vaultDocuments).values({
          id: doc.id,
          userId: neilId,
          title: doc.title,
          category: doc.category,
          fileName: doc.fileName,
          fileSizeBytes: encrypted.fileSizeBytes,
          fileType: doc.fileType,
          uploadDate: doc.uploadDate,
          isStarred: doc.isStarred,
          encryptionMethod: 'AES-256-GCM',
          checksumSha256: encrypted.checksumSha256,
          issuingAuthority: doc.issuingAuthority,
          academicYear: doc.academicYear,
          status: 'Encrypted',
          description: doc.description,
          ciphertextBase64: encrypted.ciphertextBase64,
          encryptionIvHex: encrypted.ivHex,
          encryptionTagHex: encrypted.tagHex,
        });
      } else {
        // Update ciphertext and tags to ensure unified master key matches
        await db
          .update(schema.vaultDocuments)
          .set({
            ciphertextBase64: encrypted.ciphertextBase64,
            encryptionIvHex: encrypted.ivHex,
            encryptionTagHex: encrypted.tagHex,
            checksumSha256: encrypted.checksumSha256,
            fileSizeBytes: encrypted.fileSizeBytes,
          })
          .where(eq(schema.vaultDocuments.id, doc.id));
      }
    }
    console.log('[Seed] Encrypted documents verified and synchronized with unified AES-256-GCM.');

    // 4. Check & Seed Activity Logs
    const existingLogs = await db
      .select()
      .from(schema.activityLogs)
      .where(eq(schema.activityLogs.userId, neilId));

    if (existingLogs.length === 0) {
      console.log('[Seed] Seeding audit logs for Neil in Cloud SQL...');
      const sampleLogs = [
        {
          id: 'log-001',
          userId: neilId,
          timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
          action: 'USER_LOGIN',
          details: 'Session started via Cloud SQL & PBKDF2-SHA256 authenticated verification',
          documentTitle: undefined,
          category: undefined,
          ipAddress: '192.168.1.104',
          clientDevice: 'Chrome 122.0 (macOS)',
          status: 'SUCCESS',
        },
        {
          id: 'log-002',
          userId: neilId,
          timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
          action: 'DOCUMENT_DECRYPT',
          details: 'Decrypted and verified SHA-256 integrity checksum for review',
          documentTitle: 'Official Transcript of Records (OTR) - 3rd Year',
          category: 'Transcripts',
          ipAddress: '192.168.1.104',
          clientDevice: 'Chrome 122.0 (macOS)',
          status: 'SUCCESS',
        },
        {
          id: 'log-003',
          userId: neilId,
          timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
          action: 'DOCUMENT_UPLOAD',
          details: 'Encrypted file with AES-256-GCM at rest and stored in Cloud SQL',
          documentTitle: 'Official Transcript of Records (OTR) - 3rd Year',
          category: 'Transcripts',
          ipAddress: '192.168.1.104',
          clientDevice: 'Chrome 122.0 (macOS)',
          status: 'SUCCESS',
        },
        {
          id: 'log-004',
          userId: neilId,
          timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 12).toISOString(),
          action: 'DOCUMENT_UPLOAD',
          details: 'Uploaded Dean’s Lister Certificate with SHA-256 verification',
          documentTitle: "Dean's Lister Award Certificate - Academic Year 2024-2025",
          category: 'Certificates',
          ipAddress: '192.168.1.104',
          clientDevice: 'Chrome 122.0 (macOS)',
          status: 'SUCCESS',
        },
        {
          id: 'log-005',
          userId: neilId,
          timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 18).toISOString(),
          action: 'DOCUMENT_UPLOAD',
          details: 'Uploaded technical resume to encrypted cloud storage',
          documentTitle: 'Software Engineer & Full-Stack Developer Curriculum Vitae',
          category: 'Resumes',
          ipAddress: '192.168.1.104',
          clientDevice: 'Chrome 122.0 (macOS)',
          status: 'SUCCESS',
        },
      ];

      for (const log of sampleLogs) {
        await db.insert(schema.activityLogs).values(log);
      }
      console.log('[Seed] Audit logs successfully seeded.');
    }
  } catch (error) {
    console.error('[Seed] Error during Cloud SQL seeding:', error);
  }
}
