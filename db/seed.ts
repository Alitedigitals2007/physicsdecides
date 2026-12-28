import './load-env';
import { db } from '../lib/db';
import { platformUsers, userRoles, roles, emailTemplates } from '../db/schema';
import { hashPassword } from '../lib/auth';
import { DEFAULT_EMAIL_TEMPLATES, EMAIL_TEMPLATE_TYPES } from '../lib/email-templates';
import { eq } from 'drizzle-orm';

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL || 'owner@physics.edu';
  const password = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';
  const name = process.env.SEED_ADMIN_NAME || 'Platform Owner';

  const [existing] = await db
    .select()
    .from(platformUsers)
    .where(eq(platformUsers.email, email));
  if (existing) {
    console.log('Platform owner already exists:', email);
  } else {
    const passwordHash = await hashPassword(password);
    const [user] = await db
      .insert(platformUsers)
      .values({ email, name, password_hash: passwordHash, role: 'platform_owner' })
      .returning();

    let [role] = await db.select().from(roles).where(eq(roles.name, 'platform_owner'));
    if (!role) {
      [role] = await db
        .insert(roles)
        .values({ name: 'platform_owner', description: 'Full platform access' })
        .returning();
    }

    await db.insert(userRoles).values({ user_id: user.id, role_id: role.id });

    console.log('Seeded platform owner:', { id: user.id, email, name });
  }

  for (const type of EMAIL_TEMPLATE_TYPES) {
    const [existingTemplate] = await db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.type, type));
    if (existingTemplate) continue;
    const def = DEFAULT_EMAIL_TEMPLATES[type];
    await db.insert(emailTemplates).values({
      type: def.type,
      name: def.name,
      subject: def.subject,
      html_body: def.html_body,
      text_body: def.text_body,
    });
    console.log('Seeded email template:', type);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
