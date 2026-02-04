import { motion } from "framer-motion";
import { ArrowLeft, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const TermsOfService = () => {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Link to="/">
            <Button variant="ghost" className="mb-6">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          </Link>

          <div className="flex items-center gap-3 mb-8">
            <div className="p-3 rounded-xl bg-primary/10">
              <FileText className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-3xl font-bold">Terms of Service</h1>
          </div>

          <div className="prose prose-invert max-w-none space-y-8">
            <p className="text-muted-foreground text-lg">
              Last updated: {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </p>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">1. Acceptance of Terms</h2>
              <p className="text-muted-foreground leading-relaxed">
                Welcome to Postili. By accessing or using our social media management platform, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our services.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">2. Description of Service</h2>
              <p className="text-muted-foreground leading-relaxed">
                Postili is a social media management platform that enables content creators to schedule, manage, and publish content across multiple social media platforms. Our services include:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Content scheduling and publishing to connected social media accounts</li>
                <li>Multi-platform management (TikTok, Facebook, Instagram, LinkedIn, Twitter, Telegram, Snapchat, YouTube, Threads)</li>
                <li>Content calendar and planning tools</li>
                <li>Media upload and management</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">3. Account Registration</h2>
              <p className="text-muted-foreground leading-relaxed">
                To use Postili, you must create an account. You agree to:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Provide accurate and complete registration information</li>
                <li>Maintain the security of your account credentials</li>
                <li>Notify us immediately of any unauthorized use of your account</li>
                <li>Be responsible for all activities that occur under your account</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">4. Social Media Platform Integration</h2>
              <p className="text-muted-foreground leading-relaxed">
                Postili integrates with various social media platforms. By connecting your social media accounts, you authorize Postili to:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Access your profile information on connected platforms</li>
                <li>Publish content to your accounts on your behalf</li>
                <li>Schedule and manage posts across platforms</li>
                <li>Store necessary authentication tokens securely</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">5. TikTok Integration</h2>
              <p className="text-muted-foreground leading-relaxed">
                When using TikTok integration, you acknowledge and agree that:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Content is published using TikTok's Content Posting API</li>
                <li>You are responsible for ensuring your content complies with TikTok's Community Guidelines</li>
                <li>TikTok's own Terms of Service apply to all content published through their platform</li>
                <li>You can revoke access at any time by disconnecting your TikTok account</li>
                <li>We are not responsible for changes to TikTok's API or policies that may affect service availability</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">6. User Content and Responsibilities</h2>
              <p className="text-muted-foreground leading-relaxed">
                You are solely responsible for all content you create, schedule, and publish through Postili. You agree that:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Your content does not violate any applicable laws or regulations</li>
                <li>Your content complies with each platform's terms of service and community guidelines</li>
                <li>You have the necessary rights and permissions to publish any content including media</li>
                <li>Your content does not infringe on any third-party intellectual property rights</li>
                <li>Your content does not contain harmful, offensive, or inappropriate material</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">7. Prohibited Uses</h2>
              <p className="text-muted-foreground leading-relaxed">
                You agree not to use Postili to:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Violate any laws or regulations</li>
                <li>Publish spam, misleading content, or engage in deceptive practices</li>
                <li>Infringe on intellectual property rights</li>
                <li>Harass, abuse, or harm others</li>
                <li>Distribute malware or engage in phishing</li>
                <li>Attempt to gain unauthorized access to our systems</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">8. Data and Privacy</h2>
              <p className="text-muted-foreground leading-relaxed">
                Your use of Postili is also governed by our <Link to="/privacy-policy" className="text-primary hover:underline">Privacy Policy</Link>, which explains how we collect, use, and protect your information.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">9. Third-Party Services</h2>
              <p className="text-muted-foreground leading-relaxed">
                Postili integrates with third-party services and APIs. Each platform has its own terms:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li><a href="https://www.tiktok.com/legal/terms-of-service" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">TikTok Terms of Service</a></li>
                <li><a href="https://www.facebook.com/terms.php" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Facebook Terms of Service</a></li>
                <li><a href="https://help.instagram.com/581066165581870" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Instagram Terms of Use</a></li>
                <li><a href="https://www.linkedin.com/legal/user-agreement" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">LinkedIn User Agreement</a></li>
                <li><a href="https://twitter.com/tos" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Twitter/X Terms of Service</a></li>
                <li><a href="https://www.youtube.com/t/terms" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a></li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">10. Disclaimer of Warranties</h2>
              <p className="text-muted-foreground leading-relaxed">
                Postili is provided "as is" and "as available" without warranties of any kind. We do not guarantee that:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>The service will be uninterrupted or error-free</li>
                <li>Social media platform APIs will remain available or unchanged</li>
                <li>Scheduled posts will be published successfully in all circumstances</li>
                <li>The service will meet all your requirements</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">11. Limitation of Liability</h2>
              <p className="text-muted-foreground leading-relaxed">
                To the maximum extent permitted by law, Postili shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising from your use of our services.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">12. Account Termination</h2>
              <p className="text-muted-foreground leading-relaxed">
                We reserve the right to suspend or terminate your account if you violate these Terms of Service. You may also delete your account at any time through the platform settings.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">13. Changes to Terms</h2>
              <p className="text-muted-foreground leading-relaxed">
                We may update these Terms of Service from time to time. We will notify you of material changes by posting the updated terms and updating the "Last updated" date. Your continued use of Postili after changes constitutes acceptance of the new terms.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">14. Contact Us</h2>
              <p className="text-muted-foreground leading-relaxed">
                If you have any questions about these Terms of Service, please contact us:
              </p>
              <p className="text-muted-foreground">
                Email: terms@postili.app
              </p>
            </section>
          </div>

          <div className="mt-12 pt-8 border-t border-border flex flex-col items-center gap-4">
            <div className="flex gap-4">
              <Link to="/terms" className="text-primary hover:underline text-sm">Terms of Service</Link>
              <span className="text-muted-foreground">|</span>
              <Link to="/privacy-policy" className="text-primary hover:underline text-sm">Privacy Policy</Link>
            </div>
            <p className="text-center text-muted-foreground text-sm">
              © {new Date().getFullYear()} Postili. All rights reserved.
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default TermsOfService;
