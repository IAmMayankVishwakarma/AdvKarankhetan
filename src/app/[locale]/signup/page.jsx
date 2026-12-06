import AuthForm from "@/Components/Auth/AuthForm";

export const metadata = {
  title: "Create an Account | Karan Khetan",
  robots: { index: false, follow: false },
};

export default async function SignupPage({ searchParams }) {
  const query = await searchParams;
  return <AuthForm mode="signup" googleError={query.error === "google"} />;
}
