"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, CheckCircle2, ExternalLink } from "lucide-react";
import { ArdyTreeArchLineArt } from "./LineArt";
import { ArdyButton, ardySegmentClass } from "@/components/ui/ArdyUI";

interface WaitlistStudioProps {
  lang: "en" | "ar";
}

export default function WaitlistStudio({ lang }: WaitlistStudioProps) {
  const [email, setEmail] = useState("");
  const [interest, setInterest] = useState<"investor" | "grower" | "researcher">("investor");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isAr = lang === "ar";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await fetch("https://formsubmit.co/ajax/almonther.art@gmail.com", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email,
          partnerCategory: interest,
          _subject: `ARDY Partnership Briefing (${interest}) from ${email}`,
          source: "Partnership Studio Section",
        }),
      });
      if (!res.ok) throw new Error("Submission failed");
      setIsSubmitted(true);
    } catch {
      window.location.href = `mailto:almonther.art@gmail.com?subject=${encodeURIComponent(
        `ARDY Partnership Briefing (${interest})`
      )}&body=${encodeURIComponent(`Contact Email: ${email}\nPartner Category: ${interest}`)}`;
      setIsSubmitted(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="partner" className="w-full max-w-[1600px] mx-auto px-4 sm:px-12 lg:px-16 py-14 sm:py-24 border-t border-teal/15">
      {/* Fluid Panoramic Partnership Studio Spread (Uncontained, Screen-Wide) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
        {/* Left Column (Span 6): Strategic Narrative & Partnership Tracks */}
        <div className="lg:col-span-6 space-y-6">
          <div className="flex items-center gap-3">
            <ArdyTreeArchLineArt className="w-8 h-8 text-teal shrink-0" />
            <span className="font-mono text-xs text-teal font-semibold uppercase tracking-widest">
              {isAr ? "مسرعات الأعمال والشركاء الميدانيين" : "ACCELERATOR ACCESS & PILOT PARTNERSHIP STUDIO"}
            </span>
          </div>

          <h2 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-pine font-sans leading-[1.12]">
            {isAr
              ? "انضم إلى برنامج الشراكات وتجارب المعايرة الميدانية"
              : "Join the ARDY Partnership & Calibration Program"}
          </h2>

          <p className="text-base sm:text-lg text-pine/80 font-sans leading-relaxed">
            {isAr
              ? "نوجه هذا العمل لمسرعات الأعمال والمستثمرين المهتمين بالأمن المائي والتكنولوجيا الزراعية العميقة (مثل Flat6Labs و Falak و AUC Venture Lab)، إضافة إلى المزارع الكبرى في توشكى والدلتا."
              : "Prepared for venture partners, accelerators (Flat6Labs, Falak, AUC Venture Lab), and pilot farm operators across Upper Egypt and the Nile Delta."}
          </p>

          {/* Strategic Feature List */}
          <div className="space-y-4 pt-4 border-t border-sage/75 text-xs sm:text-sm font-sans text-pine/85">
            <div className="flex items-start gap-3">
              <span className="text-teal font-semibold font-mono">01</span>
              <div>
                <strong className="text-pine block font-semibold">
                  {isAr ? "وصول خاص لغرفة بيانات المستثمرين ومسرعات الأعمال" : "Investor & Accelerator Data Room Access"}
                </strong>
                <span className="text-pine/70 text-xs">
                  {isAr
                    ? "نموذج العمل، خارطة الطريق التقنية، ونتائج المعايرة الرادارية الميدانية."
                    : "Full business model, technical milestones, and calibrated radar validation datasets."}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="text-teal font-semibold font-mono">02</span>
              <div>
                <strong className="text-pine block font-semibold">
                  {isAr ? "نشر عقد الاستشعار الميدانية بالمزارع الشريكة" : "In-Situ IoT Node Pilot Deployments"}
                </strong>
                <span className="text-pine/70 text-xs">
                  {isAr
                    ? "تركيب مجسات FDR 70MHz في توشكى ووادي قنا ودلتا النيل للمعايرة الفورية."
                    : "Deployment of custom FDR capacitance nodes across Toshka, Qena, and Delta fields."}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="text-teal font-semibold font-mono">03</span>
              <div>
                <strong className="text-pine block font-semibold">
                  {isAr ? "تكامل سحابي مباشر مع بيانات الأقمار الاصطناعية" : "Direct Orbital Telemetry Pipeline"}
                </strong>
                <span className="text-pine/70 text-xs">
                  {isAr
                    ? "بيانات رطوبة حجمية أسبوعية متجددة بدقة تفريق ١٠ أمتار للمحاصيل الاستراتيجية."
                    : "Automated weekly volumetric soil moisture delivery at 10m spatial resolution."}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (Span 6): Airy Light-First Partnership Briefing Card */}
        <div className="lg:col-span-6 bg-white text-pine rounded-2xl border border-sage/80 p-7 sm:p-10 shadow-xs">
          <div className="space-y-6">
            <div>
              <span className="font-mono text-xs text-teal font-semibold uppercase tracking-wider block mb-1">
                {isAr ? "طلب إيجاز مؤسسي" : "Institutional briefing"}
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold text-pine font-sans">
                {isAr ? "طلب إيجاز الشراكة الفني" : "Request Institutional Briefing"}
              </h3>
              <p className="text-xs sm:text-sm text-pine/70 font-sans mt-1">
                {isAr
                  ? "أدخل بريدك المؤسسي لتلقي الملف الاستثماري وعينات البيانات الرادارية."
                  : "Enter your corporate or institutional email to receive our deck and telemetry samples."}
              </p>
            </div>

            <AnimatePresence mode="wait">
              {!isSubmitted ? (
                <motion.form
                  key="form"
                  initial={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-5"
                  onSubmit={handleSubmit}
                >
                  {/* Role Selector Segmented Control */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-pine/75 block">
                      {isAr ? "فئة الشريك" : "Partner category"}
                    </span>
                    <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-cream border border-sage/75 text-xs font-sans">
                      {(
                        [
                          { id: "investor", labelEn: "Accelerator / VC", labelAr: "مستثمر / مسرعة أعمال" },
                          { id: "grower", labelEn: "Farm Pilot Operator", labelAr: "مزرعة تجريبية" },
                          { id: "researcher", labelEn: "Academic Institution", labelAr: "جهة بحثية" },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setInterest(pill.id)}
                          className={ardySegmentClass({
                            active: interest === pill.id,
                            tone: "light",
                          })}
                        >
                          {isAr ? pill.labelAr : pill.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Input & Action */}
                  <div className="space-y-1.5">
                    <label htmlFor="partner-email" className="text-xs font-medium text-pine/75 block">
                      {isAr ? "البريد المؤسسي" : "Institutional email"}
                    </label>
                    <input
                      id="partner-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="partner@accelerator.com"
                      className="w-full h-11 bg-cream/60 border border-sage px-4 rounded-lg text-pine placeholder:text-pine/45 focus:outline-none focus:border-teal transition-colors text-sm font-sans"
                      required
                    />
                  </div>

                  <ArdyButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    disabled={isSubmitting}
                  >
                    <span>
                      {isSubmitting
                        ? isAr
                          ? "جاري الإرسال..."
                          : "Sending Request..."
                        : isAr
                        ? "إرسال طلب الإيجاز التقني"
                        : "Submit Briefing Request"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </ArdyButton>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs font-sans text-pine/65 pt-2 gap-2">
                    <span>{isAr ? "سرية تامة. رد مباشر خلال ٢٤ ساعة." : "Strict institutional confidentiality. 24h direct response."}</span>
                    <a
                      href="mailto:almonther.art@gmail.com?subject=Direct%20Inquiry:%20ARDY%20Partnership"
                      className="text-teal hover:text-pine hover:underline font-mono font-medium"
                    >
                      almonther.art@gmail.com
                    </a>
                  </div>
                </motion.form>
              ) : (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-sage/25 border border-sage/85 rounded-xl p-8 text-center space-y-4"
                >
                  <div className="w-12 h-12 rounded-full bg-white border border-sage text-teal mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-teal" />
                  </div>
                  <h4 className="text-xl font-bold text-pine font-sans">
                    {isAr ? "تم تسجيل طلبك بنجاح" : "Partnership Request Received"}
                  </h4>
                  <p className="text-xs sm:text-sm text-pine/75 max-w-md mx-auto font-sans leading-relaxed">
                    {isAr
                      ? "سيتواصل معك مهندسو المشروع بالملف الاستثماري وبيانات المعايرة الميدانية لشبكة الاستشعار."
                      : "Our engineering leads will deliver our technical paper, orbital SAR samples, and telemetry validation data directly to your inbox."}
                  </p>
                  <a
                    href="https://docs.google.com/document/d/1U6_Y6hu-2PCKvcQkDrzBDLMt-yY6lOkeA8bY6i9xm4M/edit"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs text-teal hover:text-pine hover:underline font-semibold font-sans pt-2"
                  >
                    <span>{isAr ? "تصفح وثيقة مقترح التخرج الأكاديمي كاملة" : "Read official graduation proposal document"}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}