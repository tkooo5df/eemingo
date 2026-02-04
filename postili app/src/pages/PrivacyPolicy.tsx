import { motion } from "framer-motion";
import { ArrowLeft, Shield } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const PrivacyPolicy = () => {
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
              <Shield className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-3xl font-bold">Privacy Policy</h1>
          </div>

          <div className="prose prose-invert max-w-none space-y-8">
            <p className="text-muted-foreground text-lg">
              Last updated: {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </p>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">1. Introduction</h2>
              <p className="text-muted-foreground leading-relaxed">
                Welcome to Postili. This Privacy Policy explains how we collect, use, and safeguard your information when you use our social media management platform.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Postili is a social media management platform that helps content creators schedule, manage, and publish content across multiple social media platforms including TikTok, Facebook, Instagram, LinkedIn, Twitter, Telegram, Snapchat, YouTube, and Threads.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">2. Information We Collect</h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p><strong className="text-foreground">Account Information:</strong> When you create an account, we collect your email address and authentication credentials.</p>
                <p><strong className="text-foreground">Social Media Accounts:</strong> When you connect your social media accounts (Facebook, Instagram, LinkedIn, Twitter, TikTok, Telegram, Snapchat, YouTube, Threads), we store access tokens, refresh tokens, and profile information necessary to manage posts on your behalf.</p>
                <p><strong className="text-foreground">TikTok Account Data:</strong> When you connect your TikTok account, we store your TikTok user ID, display name, avatar, and OAuth tokens. This information is used solely to publish content to your TikTok account as authorized by you.</p>
                <p><strong className="text-foreground">Content:</strong> We store content you create, including posts, images, videos, captions, and scheduling information.</p>
                <p><strong className="text-foreground">Usage Data:</strong> We collect information about how you interact with our platform to improve our services.</p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">3. How We Use Your Information</h2>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>To provide and maintain our social media management services</li>
                <li>To authenticate and manage your connected social media accounts</li>
                <li>To publish and schedule your content to connected platforms including TikTok</li>
                <li>To manage your content calendar and scheduling preferences</li>
                <li>To improve and optimize our platform</li>
                <li>To communicate with you about service updates</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">4. TikTok Data Usage</h2>
              <p className="text-muted-foreground leading-relaxed">
                When you connect your TikTok account to Postili, the following data is accessed and used:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li><strong className="text-foreground">Publishing Content:</strong> We use TikTok's Content Posting API to publish videos to your TikTok account when you schedule or request a post</li>
                <li><strong className="text-foreground">Profile Information:</strong> Your TikTok username and avatar are displayed within the app to identify your connected account</li>
                <li><strong className="text-foreground">Token Storage:</strong> OAuth tokens are securely stored to maintain the connection and publish on your behalf</li>
                <li><strong className="text-foreground">No Data Sale:</strong> We do not sell your TikTok data or any personal information to third parties</li>
                <li><strong className="text-foreground">Data Deletion:</strong> When you disconnect your TikTok account, all associated tokens and cached profile information are immediately deleted</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">5. Data Sharing</h2>
              <p className="text-muted-foreground leading-relaxed">
                We do not sell your personal information. We may share data only in the following circumstances:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li><strong className="text-foreground">Social Media Platforms:</strong> Content is sent to platforms you have connected (TikTok, Facebook, Instagram, etc.) for publishing purposes as authorized by you</li>
                <li><strong className="text-foreground">Service Providers:</strong> We use trusted third-party services for hosting and infrastructure that process data on our behalf</li>
                <li><strong className="text-foreground">Legal Requirements:</strong> We may disclose information if required by law or to protect our rights</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">6. Data Security</h2>
              <p className="text-muted-foreground leading-relaxed">
                We implement industry-standard security measures to protect your data:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Encryption of data in transit (TLS/SSL) and at rest</li>
                <li>Secure OAuth 2.0 authentication protocols</li>
                <li>Encrypted storage of access tokens and credentials</li>
                <li>Regular security audits and monitoring</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">7. Data Retention and Deletion</h2>
              <p className="text-muted-foreground leading-relaxed">
                We retain your data for as long as your account is active or as needed to provide our services. You can request deletion of your data at any time by:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li>Disconnecting individual social media accounts (removes associated tokens and data)</li>
                <li>Deleting your Postili account (removes all your data from our systems)</li>
                <li>Contacting us at privacy@postili.app to request data deletion</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">8. Your Rights</h2>
              <p className="text-muted-foreground leading-relaxed">
                You have the following rights regarding your personal data:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li><strong className="text-foreground">Access:</strong> Request a copy of your personal data</li>
                <li><strong className="text-foreground">Correction:</strong> Request correction of inaccurate data</li>
                <li><strong className="text-foreground">Deletion:</strong> Request deletion of your data</li>
                <li><strong className="text-foreground">Portability:</strong> Request transfer of your data</li>
                <li><strong className="text-foreground">Revocation:</strong> Disconnect any social media account at any time</li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">9. Third-Party Services</h2>
              <p className="text-muted-foreground leading-relaxed">
                Our platform integrates with third-party social media services. Each platform has its own privacy policy:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-2 leading-relaxed">
                <li><a href="https://www.tiktok.com/legal/privacy-policy" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">TikTok Privacy Policy</a></li>
                <li><a href="https://www.facebook.com/privacy/policy" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Facebook/Instagram Privacy Policy</a></li>
                <li><a href="https://www.linkedin.com/legal/privacy-policy" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">LinkedIn Privacy Policy</a></li>
                <li><a href="https://twitter.com/privacy" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Twitter/X Privacy Policy</a></li>
                <li><a href="https://policies.google.com/privacy" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">YouTube Privacy Policy</a></li>
              </ul>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">10. Changes to This Policy</h2>
              <p className="text-muted-foreground leading-relaxed">
                We may update this Privacy Policy from time to time. We will notify you of any material changes by posting the new Privacy Policy on this page and updating the "Last updated" date.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">11. Contact Us</h2>
              <p className="text-muted-foreground leading-relaxed">
                If you have any questions about this Privacy Policy or our data practices, please contact us:
              </p>
              <p className="text-muted-foreground">
                Email: privacy@postili.app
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

export default PrivacyPolicy;
