import { authPost } from "@/lib/auth-http";

export function POST(request: Request) {
  return authPost(request, "register");
}
