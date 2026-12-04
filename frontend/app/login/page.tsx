import AuthForm from "../account/AuthForm";
export default async function Page({ searchParams }: { searchParams: Promise<{ auth_error?: string }> }) {
  return <AuthForm mode="login" failed={Boolean((await searchParams).auth_error)} />;
}
