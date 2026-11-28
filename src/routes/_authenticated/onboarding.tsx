import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Loader2, Sprout } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [
      { title: "Welcome — Study Bud" },
      { name: "description", content: "Tell Study Bud a little about you." },
      { property: "og:title", content: "Welcome — Study Bud" },
      {
        property: "og:description",
        content: "Tell Study Bud a little about you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("name, university, course_of_study, level, church_unit, onboarded")
      .eq("id", context.user.id)
      .maybeSingle();
    if (profile?.onboarded) {
      throw redirect({ to: "/dashboard" });
    }
    return { profile };
  },
  component: OnboardingPage,
});

const LEVELS = ["100", "200", "300", "400", "500", "Postgraduate"];
const STUDY_TIMES = ["Morning", "Afternoon", "Evening"] as const;

function OnboardingPage() {
  const navigate = useNavigate();
  const { user, profile } = Route.useRouteContext();

  const [name, setName] = useState(profile?.name ?? "");
  const [university, setUniversity] = useState(profile?.university ?? "");
  const [course, setCourse] = useState(profile?.course_of_study ?? "");
  const [level, setLevel] = useState(profile?.level ?? "");
  const [churchUnit, setChurchUnit] = useState(profile?.church_unit ?? "");
  const [studyTimes, setStudyTimes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  function toggleStudyTime(time: string) {
    setStudyTimes((current) =>
      current.includes(time) ? current.filter((t) => t !== time) : [...current, time],
    );
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !university.trim() || !course.trim() || !level) {
      toast.error("Just a few blanks left — fill everything in and you're done.");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        name: name.trim(),
        university: university.trim(),
        course_of_study: course.trim(),
        level,
        church_unit: churchUnit.trim() || null,
        preferred_study_times: studyTimes,
        onboarded: true,
      })
      .eq("id", user.id);
    if (error) {
      toast.error("That didn't save — give it one more try.");
      setSaving(false);
      return;
    }
    toast.success("All set — welcome aboard!");
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 py-10">
      <Card className="w-full max-w-md border-border/70 shadow-sm">
        <CardHeader className="items-center text-center">
          <span className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Sprout className="size-6" />
          </span>
          <CardTitle className="font-display text-2xl">Let's get you settled in</CardTitle>
          <CardDescription className="text-base">
            A few quick details so Study Bud can plan around your life — you can change any of this
            later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">What should we call you?</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tobi"
                autoComplete="name"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="university">University</Label>
              <Input
                id="university"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="e.g. University of Lagos"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="course">Course of study</Label>
              <Input
                id="course"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g. Computer Science"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="church-unit">Church unit (optional)</Label>
              <Input
                id="church-unit"
                value={churchUnit}
                onChange={(e) => setChurchUnit(e.target.value)}
                placeholder="e.g. Choir, Media, or Ushering"
              />
              <p className="text-xs text-muted-foreground">
                This profile detail is private to your account.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Level</Label>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger>
                  <SelectValue placeholder="Pick your level" />
                </SelectTrigger>
                <SelectContent>
                  {LEVELS.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l === "Postgraduate" ? l : `${l} level`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>When do you study best?</Label>
              <div className="flex flex-wrap gap-2">
                {STUDY_TIMES.map((time) => {
                  const active = studyTimes.includes(time);
                  return (
                    <Button
                      key={time}
                      type="button"
                      variant={active ? "default" : "outline"}
                      size="sm"
                      onClick={() => toggleStudyTime(time)}
                    >
                      {time}
                    </Button>
                  );
                })}
              </div>
            </div>
            <Button type="submit" size="lg" className="mt-2" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {saving ? "Saving…" : "Start my first week"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
