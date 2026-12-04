import { readApi } from "@/lib/api/server";
import SettingsForm from "./settings-form";

export default async function Settings() {
  const [preferences, rules] = await Promise.all([readApi("preferences/"), readApi("category-rules/")]);
  return (
    <section className="mx-auto max-w-4xl">
      <header className="workspace-page-heading">
        <h1>Workspace settings</h1>
        <p>Manage category suggestions and choose which reports you receive by email.</p>
      </header>
      <SettingsForm preferences={preferences} rules={rules} />
    </section>
  );
}
