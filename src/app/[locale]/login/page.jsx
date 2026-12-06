import AuthForm from "@/Components/Auth/AuthForm";

export const metadata = {
  title: "Login | Karan Khetan",
  robots: { index: false, follow: false },
};

export default async function LoginPage({ searchParams }) {
  const query = await searchParams;
  return <AuthForm mode="login" googleError={query.error === "google"} />;
}
