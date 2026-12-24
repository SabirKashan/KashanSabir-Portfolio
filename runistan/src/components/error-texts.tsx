"use client";

import { createContext, useContext } from "react";

interface ErrorTexts {
  title: string;
  text: string;
  again: string;
}

/**
 * The error page runs in the browser, where the translation files are not loaded. The layout gives it
 * these three texts.
 */
const Texts = createContext<ErrorTexts | null>(null);

export function ErrorTextsProvider({ texts, children }: { texts: ErrorTexts; children: React.ReactNode }) {
  return <Texts value={texts}>{children}</Texts>;
}

export const useErrorTexts = () => useContext(Texts);
