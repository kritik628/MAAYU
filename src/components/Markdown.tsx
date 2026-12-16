import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";

/**
 * Note renderer: GitHub-flavoured markdown + syntax-highlighted code (C++ and others).
 * Raw HTML in notes is not rendered (react-markdown's default), so a pasted snippet can't inject markup.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: true, subset: ["cpp", "c", "python", "java", "sql", "javascript", "typescript", "bash", "json"] }]]}
        components={{
          a: ({ href, children }) => {
            const external = !!href && /^https?:\/\//.test(href);
            return (
              <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
                {children}
              </a>
            );
          },
          img: ({ src, alt }) => {
            const s = typeof src === "string" ? src : "";
            if (!s.startsWith("/api/files/") && !s.startsWith("https://")) return <span className="text-faint">[image: {alt}]</span>;
            return (
              <a href={s} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- user uploads with unknown dimensions */}
                <img src={s} alt={alt ?? ""} loading="lazy" />
              </a>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
