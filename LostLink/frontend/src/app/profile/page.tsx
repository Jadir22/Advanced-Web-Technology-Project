import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ApiError, apiJson } from "@/lib/api";
import { Feedback } from "@/components/ui/lostlink";
import { profileSchema } from "./schema";
import ProfileView from "./profile-view";

export const metadata: Metadata = { title: "My Profile | LostLink" };

async function Account() {
  await connection();
  let profile;
  try {
    profile = profileSchema.parse(await apiJson("/users/me"));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    return <Feedback state="error" title="Could not load your profile">
      <a href="/profile" className="underline">Try again</a>
    </Feedback>;
  }
  const joined = new Date(profile.createdAt).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka",
  });
  return <ProfileView key={profile.id} initial={profile} joined={joined} />;
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<Feedback state="loading" title="Loading your profile…" />}>
      <Account />
    </Suspense>
  );
}
