import { createRequire } from 'node:module';
const { Client } = createRequire(`${process.cwd()}/apps/api/package.json`)(
  'pg',
);
export async function cleanupPersonalFixture() {
  const url = process.env.TEST_DATABASE_URL;
  if (
    !url ||
    !process.env.DATABASE_URL ||
    new URL(url).pathname === new URL(process.env.DATABASE_URL).pathname
  )
    throw new Error('Banco E2E deve ser isolado.');
  const db = new Client({ connectionString: url });
  await db.connect();
  const id = '00000000-0000-4000-8000-000000000014';
  try {
    await db.query('BEGIN');
    const rows = await db.query('SELECT email FROM "Coach" WHERE id=$1', [id]);
    if (rows.rows[0] && rows.rows[0].email !== 'personal-e2e@balducore.test')
      throw new Error('Identidade da fixture divergente.');
    for (const table of [
      'MonitoringEvent',
      'SportsAnalysis',
      'ActivitySample',
      'ActivitySplit',
      'Activity',
      'IntegrationEvent',
      'GarminConnection',
      'PersonalDataAccess',
      'CoachAthleteRelationship',
      'Athlete',
      'AuditLog',
    ])
      await db.query(`DELETE FROM "${table}" WHERE "coachId"=$1`, [id]);
    await db.query('DELETE FROM "Coach" WHERE id=$1 AND email=$2', [
      id,
      'personal-e2e@balducore.test',
    ]);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}
