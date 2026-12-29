import type { Metadata } from "next";
import Image from "next/image";
import { Brand } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/lostlink";
import LoginForm from "./login-form";

export const metadata: Metadata = { title: "Login | LostLink" };

// Native positions on Figma's 472 × 280 illustration canvas.
const layers = [
  ["PaleBlueShape", 126.82, 79.3, 119.205, 121.706],
  ["PaleMintShape", 219.62, 77, 118.209, 110.522],
  ["ConnectionCurves", 108.5, 97.5, 246, 120.081],
  ["BlueLink", 152, 122.5, 112, 70, -32],
  ["TealLink", 208.84, 87, 112, 70, -32],
  ["BlueLinkFrontCrossing", 211.93, 105.91, 32.8527, 27.0672, -32],
  ["AccentDots", 118.2, 64.3, 238.8, 143.2],
] as const;

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh flex-1 max-lg:content-center bg-[#EEF8FF] lg:grid-cols-[17fr_19fr] lg:bg-white">
      <div className="flex flex-col items-center bg-[#EEF8FF] px-5 pt-7 text-center lg:items-start lg:pt-12 lg:pl-[max(3vw,calc(100%_-_576px))] lg:text-left">
        <Brand />
        <div className="mt-5 max-w-[487px] lg:mt-32">
          <h2 className="text-[26px] leading-[1.15] font-bold lg:text-[44px]">
            Reconnect what matters
          </h2>
          <p className="mt-2 text-sm leading-[1.6] text-muted-foreground lg:mt-5 lg:text-[17px]">
            Private matching. Secure recovery.
          </p>
        </div>
        <div aria-hidden="true" className="relative mt-10 hidden h-[280px] w-full max-w-[472px] lg:block">
          {layers.map(([name, left, top, width, height, angle]) => (
            <Image key={name} alt="" src={`/lostlink/login/${name}.svg`}
              width={Math.round(width)} height={Math.round(height)} unoptimized
              className="absolute max-w-none"
              style={{ left: `calc(50% + ${left - 236}px)`, top, width, height,
                transform: angle ? `rotate(${angle}deg)` : undefined }} />
          ))}
        </div>
      </div>
      <section aria-labelledby="login-title" className="flex min-w-0 justify-center px-4 pt-8 pb-10 lg:items-center lg:px-10 lg:py-16">
        <Card className="h-fit w-full max-w-[552px] p-5! shadow-[0_8px_32px_#103c690a] sm:p-[39px]! lg:min-h-[576px]">
          <h1 id="login-title" className="text-[26px] leading-[1.2] font-bold sm:text-[30px]">Welcome Back</h1>
          <p className="mt-2.5 text-[15px] leading-[1.6] text-muted-foreground">Log in to continue to LostLink</p>
          <LoginForm />
        </Card>
      </section>
    </main>
  );
}
