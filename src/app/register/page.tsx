import React from "react";

import { AuthPage } from "../components/auth-page";

export default function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  return <AuthPage mode="register" searchParams={searchParams} />;
}
