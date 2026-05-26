/**
 * GenZPlug — Custom _document.tsx
 * Full HTML structure, font preloads, meta tags, and structured data
 */
import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* Charset */}
        <meta charSet="UTF-8" />

        {/* Preconnect */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />

        {/* Favicon family */}
        <link rel="icon"             href="/icons/icon-32.png"  sizes="32x32"  type="image/png" />
        <link rel="icon"             href="/icons/icon-96.png"  sizes="96x96"  type="image/png" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" sizes="192x192"/>
        <link rel="mask-icon"        href="/icons/safari-pinned.svg" color="#00f5c8" />
        <meta name="msapplication-TileColor" content="#06060f" />

        {/* PWA */}
        <link rel="manifest" href="/manifest.json" />
        <meta name="mobile-web-app-capable"         content="yes" />
        <meta name="apple-mobile-web-app-capable"   content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title"     content="GenZPlug" />

        {/* Color scheme */}
        <meta name="color-scheme" content="dark" />

        {/* Structured data */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context":   "https://schema.org",
          "@type":      "WebApplication",
          name:         "GenZPlug",
          url:          "https://genzplug.com",
          description:  "Connect. Play. Create. Monetize. The next-gen social platform.",
          applicationCategory: "SocialNetworkingApplication",
          operatingSystem: "Any",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        })}} />

        {/* Fonts — preloaded for performance */}
        <link
          href="https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=Nunito:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />

        {/* Analytics placeholder — swap with your provider */}
        {process.env.NEXT_PUBLIC_GA_ID && (
          <>
            <script async src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_ID}`} />
            <script dangerouslySetInnerHTML={{ __html: `
              window.dataLayer=window.dataLayer||[];
              function gtag(){dataLayer.push(arguments);}
              gtag('js',new Date());
              gtag('config','${process.env.NEXT_PUBLIC_GA_ID}',{page_path:window.location.pathname});
            `}} />
          </>
        )}
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
