/**
 * Creates an administrator. Needed once, because only admins can add people.
 *
 *   npm run create-admin -- you@company.com "Your Name"
 */
import { createUserSchema } from "@/lib/domain/schemas";
import { adminAuth } from "@/lib/server/firebase-admin";
import { provisionUser } from "@/lib/server/services/users";

async function main() {
  const [email, displayName] = process.argv.slice(2);
  const input = createUserSchema.safeParse({ email, displayName, role: "ADMIN", department: "", jobTitle: "" });
  if (!input.success) {
    console.error('Usage: npm run create-admin -- you@company.com "Your Name"');
    process.exit(1);
  }
  await provisionUser(input.data);
  const link = await adminAuth().generatePasswordResetLink(input.data.email);
  console.log(`\nAdmin created for ${input.data.email}.`);
  console.log("Open this link to choose a password. Anyone with it can set the password, so don't share it:\n");
  console.log(`${link}\n`);
}

main().catch((error: Error) => {
  console.error(`\nCouldn't create the admin: ${error.message}`);
  process.exit(1);
});
