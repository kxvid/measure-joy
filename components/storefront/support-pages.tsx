"use client";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Camera,
  Heart,
  Wrench,
  Mail,
  MapPin,
  Copy,
  Check,
  Plus,
} from "lucide-react";
import { useStorefrontCopy } from "./copy-provider";
import { SiteHeader, SiteFooter } from "./site-chrome";
const LIVE = "";
const faqs = [
  {
    group: "Finding your camera",
    items: [
      [
        "What makes a vintage digital camera different?",
        "Early digital cameras have their own color, flash, texture, and handling. Choose a camera for the kind of photographs you enjoy, then check its listing for the specific features and condition.",
      ],
      [
        "Are the photos of the actual item?",
        "Yes. See the photos on each listing for the item itself. Our campaign photos are separate.",
      ],
      [
        "What comes with my camera?",
        "Check the listing to see whether a battery, charger or memory card is included. If you’re unsure what fits, ask us about your model before ordering.",
      ],
      [
        "Can I find film cameras here too?",
        "Yes. Use the Film & instant cameras category to explore the current collection, or select Digital cameras for early digital favorites.",
      ],
    ],
  },
  {
    group: "Orders & payment",
    items: [
      [
        "How do I buy a camera?",
        "Add the camera to your bag or choose “Buy this find now” on the listing. Check the price and availability at checkout before you pay.",
      ],
      [
        "Why did a camera become unavailable?",
        "Saving a camera doesn’t reserve it. Someone else can buy it while it’s in your saved finds. Check availability at checkout.",
      ],
      [
        "Where can I find my order details?",
        "Check your confirmation email. If you need a hand, choose “Help with an order” on our contact form and include your order reference.",
      ],
      [
        "Where do I find shipping and return details?",
        "Our Shipping and Returns pages explain the store policies. The shipping options and amounts shown at checkout apply to your order.",
      ],
    ],
  },
  {
    group: "Repairs & care",
    items: [
      [
        "Can I ask about a camera I already own?",
        "Yes. Send Christian a repair request with the brand, model and a description of what’s going wrong.",
      ],
      [
        "Does a request commit me to a repair?",
        "No. You can ask for an assessment or quote first. Wait for shipping instructions from the workshop before sending your camera.",
      ],
      [
        "What happens after I send a request?",
        "Christian can follow up by phone or email, depending on your preference. To add details, email him with your name and camera model.",
      ],
      [
        "Can you fix every camera?",
        "It depends on the model, what’s wrong and whether parts are available. Tell us what happens when you try to use the camera.",
      ],
    ],
  },
];
export function AboutPage() {
  const copy = useStorefrontCopy();
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="support-page">
        <section className="support-hero about-hero">
          <p className="eyebrow">THE MEASURE JOY WAY</p>
          <h1>
            For the moments
            <br />
            you can’t <em>recreate.</em>
          </h1>
          <p>
            We’re here for the feeling. The flash-lit faces. The accidental
            favorites.
            <br />
            And the little cameras that help us notice more.
          </p>
        </section>
        <section className="about-editorial">
          <img
            src="/editorial/lifestyle.webp"
            alt="Friends making memories by the coast, from the Measure Joy campaign"
          />
          <div>
            <p className="eyebrow">OLD SOULS. NEW STORIES.</p>
            <h2>
              A fresh start.
              <br />
              <em>For you both.</em>
            </h2>
            <p>{copy.about_paragraph1}</p>
            <p>{copy.about_paragraph2}</p>
            <a className="text-link" href="/shop">
              Shop vintage cameras <ArrowUpRight size={18} />
            </a>
          </div>
        </section>
        <section className="about-values">
          <div>
            <Camera />
            <h3>Keep the character.</h3>
            <p>
              Interesting cameras, actual item photos, and the details you need
              to choose well.
            </p>
          </div>
          <div>
            <Heart />
            <h3>Follow the feeling.</h3>
            <p>
              Pass the camera around the table. You might love the photos you didn’t take.
            </p>
          </div>
          <div>
            <Wrench />
            <h3>Give it another life.</h3>
            <p>
              Care and repair can keep a beloved camera in the picture for
              another chapter.
            </p>
            <a href="/repair">
              Meet the workshop <ArrowUpRight size={14} />
            </a>
          </div>
        </section>
        <section className="support-callout">
          <p className="eyebrow">GOOD CAMERAS. GREAT STORIES.</p>
          <h2>
            Your next chapter
            <br />
            <em>starts with a click.</em>
          </h2>
          <a href="/shop" className="button button-dark">
            Shop the collection <ArrowUpRight size={18} />
          </a>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
export function FAQPage() {
  const [query, setQuery] = useState("");
  const found = faqs
    .map((g) => ({
      ...g,
      items: g.items.filter(([q, a]) =>
        (q + " " + a).toLowerCase().includes(query.toLowerCase()),
      ),
    }))
    .filter((g) => g.items.length);
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="support-page">
        <section className="support-hero">
          <p className="eyebrow">A LITTLE CLARITY</p>
          <h1>
            Good questions.
            <br />
            <em>Clear answers.</em>
          </h1>
          <p>Find answers about choosing a camera, placing an order or asking for a repair.</p>
          <input
            className="faq-search"
            aria-label="Search frequently asked questions"
            placeholder="What would you like to know?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </section>
        <section className="faq-content">
          {found.length ? (
            found.map((group) => (
              <div className="faq-group" key={group.group}>
                <h2>{group.group}</h2>
                <div>
                  {group.items.map(([q, a]) => (
                    <details key={q}>
                      <summary>
                        {q}
                        <Plus size={17} />
                      </summary>
                      <p>{a}</p>
                    </details>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="faq-empty">
              No matching answers. Try “shipping”, “repair”, or “camera”.
            </p>
          )}
        </section>
        <section className="support-callout">
          <p className="eyebrow">STILL WONDERING?</p>
          <h2>
            We’re all <em>ears.</em>
          </h2>
          <a className="button button-dark" href="/contact">
            Say hello <ArrowUpRight size={18} />
          </a>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
export function ShippingPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="support-page">
        <section className="support-hero">
          <p className="eyebrow">THE JOURNEY TO YOUR DOOR</p>
          <h1>
            Sent with care.
            <br />
            <em>Received with joy.</em>
          </h1>
          <p>Everything you need for the next step, in one place.</p>
        </section>
        <section className="policy-grid">
          <article>
            <span>01 / SHIPPING</span>
            <h2>
              A good thing,
              <br />
              <em>on its way.</em>
            </h2>
            <p>
              Check delivery options and shipping costs for your address at checkout.
            </p>
            <p>
              For the current delivery estimates and full shipping terms, use
              the store’s shipping policy.
            </p>
            <a className="button button-dark" href={`${LIVE}/shipping`}>
              Read the shipping policy <ArrowUpRight size={16} />
            </a>
          </article>
          <article id="returns">
            <span>02 / RETURNS & WARRANTY</span>
            <h2>
              A little
              <br />
              <em>peace of mind.</em>
            </h2>
            <p>
              If something isn’t right, contact the workshop before returning a
              camera. Keep the order details, packaging, and included
              accessories together.
            </p>
            <p>
              Return windows, condition requirements, and warranty terms are
              covered by the current store policy.
            </p>
            <a className="button button-dark" href={`${LIVE}/returns`}>
              Read returns & warranty <ArrowUpRight size={16} />
            </a>
          </article>
        </section>
        <section className="policy-order">
          <div>
            <p className="eyebrow">ALREADY ORDERED?</p>
            <h2>
              Follow your next <em>adventure.</em>
            </h2>
            <p>
              Check your order confirmation email for order details. For a hand
              with delivery or tracking, contact the workshop with your order
              reference.
            </p>
          </div>
          <a className="button button-outline" href="/contact">
            Get help with an order <ArrowUpRight size={18} />
          </a>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
export function ContactPage() {
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [activationPending, setActivationPending] = useState(false);
  const [error, setError] = useState("");
  const token = useRef<string | null>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const email = "christianvelasquez363@gmail.com";
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    token.current ||= crypto.randomUUID();
    setSending(true);
    setError("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        signal: controller.signal,
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          topic: data.get("topic"),
          message: data.get("message"),
          website: data.get("website"),
          requestToken: token.current,
        }),
      });
      const body = await response.json();
      if (!response.ok || body.success !== true)
        throw new Error(
          body.error ||
            "We couldn’t confirm your submission. Your message is still here. Please try again.",
        );
      setActivationPending(body.status === "activation_pending");
      setSent(true);
    } catch (problem) {
      setError(
        problem instanceof Error && problem.name !== "AbortError"
          ? problem.message
          : "The connection took too long. Your message is still here. Please try again or email Christian directly.",
      );
    } finally {
      clearTimeout(timeout);
      setSending(false);
      requestAnimationFrame(() => feedback.current?.focus());
    }
  }
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="support-page">
        <section className="support-hero">
          <p className="eyebrow">LET’S TALK CAMERAS</p>
          <h1>
            A little help.
            <br />
            <em>A friendly hello.</em>
          </h1>
          <p>
            Choosing a camera or checking on an order?
            <br />
            Send Christian a note.
          </p>
        </section>
        <section className="contact-layout">
          <div className="contact-info">
            <div>
              <MapPin size={24} />
              <h2>
                From Covina,
                <br />
                <em>with love.</em>
              </h2>
              <p>
                Based in Covina, California. Get in touch before arranging a
                visit or sending a camera.
              </p>
            </div>
            <div>
              <Mail size={23} />
              <h3>The camera workshop</h3>
              <a href={`mailto:${email}`} className="contact-email">
                {email}
              </a>
              <button className="copy-contact" onClick={copy}>
                {copied ? <Check size={13} /> : <Copy size={13} />}{" "}
                {copied ? "Copied" : "Copy email address"}
              </button>
            </div>
            <a className="repair-contact-link" href="/repair">
              <Wrench />
              <span>
                Something not quite right?
                <strong>Start a repair request</strong>
              </span>
              <ArrowUpRight size={20} />
            </a>
          </div>
          {sent ? (
            <div
              className="contact-form contact-success"
              ref={feedback}
              tabIndex={-1}
              role="status"
            >
              <Check size={34} />
              <p className="eyebrow">THANKS FOR REACHING OUT</p>
              <h2>
                {activationPending ? <>Delivery <em>unconfirmed.</em></> : <>Note <em>submitted.</em></>}
              </h2>
              <p>
                {activationPending ? (
                  <>
                    To reach the workshop, please{" "}
                    <a href={`mailto:${email}`} className="underline">
                      email Christian directly
                    </a>
                    .
                  </>
                ) : (
                  <>
                    Thanks for writing to Christian. Check the email address you shared for a reply.
                  </>
                )}
              </p>
              <button
                className="button button-dark"
                onClick={() => {
                  setSent(false);
                  setActivationPending(false);
                  token.current = null;
                }}
              >
                Write another note <ArrowUpRight size={18} />
              </button>
            </div>
          ) : (
            <form
              className="contact-form"
              onSubmit={submit}
              onChange={() => {
                token.current = null;
              }}
            >
              <p className="eyebrow">A NOTE TO THE WORKSHOP</p>
              <h2>
                What’s on <em>your mind?</em>
              </h2>
              <fieldset disabled={sending}>
                <label>
                  Your name
                  <input
                    name="name"
                    required
                    maxLength={100}
                    autoComplete="name"
                    placeholder="Your name"
                  />
                </label>
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  What’s it about?
                  <select name="topic">
                    <option>A question about a camera</option>
                    <option>Help with an order</option>
                    <option>Camera care and compatibility</option>
                    <option>Something else</option>
                  </select>
                </label>
                <label>
                  Your message
                  <textarea
                    name="message"
                    required
                    minLength={10}
                    maxLength={5000}
                    placeholder="Tell us a little more…"
                    rows={6}
                  />
                </label>
                <div className="form-trap" aria-hidden="true">
                  <label>
                    Website
                    <input name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                </div>
                <button
                  className="button button-dark"
                  type="submit"
                  disabled={sending}
                >
                  {sending ? "Sending your note…" : "Send to the workshop"}{" "}
                  <ArrowUpRight size={18} />
                </button>
                <p className="contact-form-note">
                  For help with an order, include your order reference.{" "}
                  <a href="/privacy">Privacy policy</a>
                </p>
              </fieldset>
              {error && (
                <div
                  className="contact-compose-status"
                  ref={feedback}
                  tabIndex={-1}
                  role="alert"
                >
                  {error}
                </div>
              )}
            </form>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
