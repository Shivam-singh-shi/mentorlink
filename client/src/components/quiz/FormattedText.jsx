import React from "react";

/**
 * Renders plain math/chemistry strings containing ^{...} superscripts and _{...} subscripts.
 */
const FormattedText = ({ text, className = "" }) => {
  if (!text) return null;

  const parts = String(text).split(/(\^\{[^}]+\}|_\{[^}]+\})/g);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith("^{") && part.endsWith("}")) {
          return (
            <sup key={idx} className="text-[0.75em] leading-none">
              {part.slice(2, -1)}
            </sup>
          );
        }
        if (part.startsWith("_{") && part.endsWith("}")) {
          return (
            <sub key={idx} className="text-[0.75em] leading-none">
              {part.slice(2, -1)}
            </sub>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};

export default FormattedText;
