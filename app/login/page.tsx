import { headers } from "next/headers";
import config from "@/app/config";
import LoginForm from "@/components/trang-chu/LoginForm";
import { tiep } from "@/utils/tiep";
import s from "./login.module.css";
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tiep?: string }>;
}) {
  const demo =
    (await headers()).get("host")?.split(":")[0] === config.demoDomain
      ? { email: config.exampleEmail, password: config.examplePassword }
      : null;
  return (
    <main className={`khung-gia-pha ${s.cua}`}>
      <LoginForm
        title={config.siteName}
        demo={demo}
        next={tiep((await searchParams).tiep)}
      />
    </main>
  );
}
