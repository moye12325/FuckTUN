import { Languages } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { readLanguage, saveLanguage, textFor, type Language } from "./i18n";

const Locale = createContext<Language>("zh-CN");
const Choice = createContext<(language: Language) => void>(() => {});
export function useLanguage() {
  return useContext(Locale);
}
export function useText() {
  return textFor(useContext(Locale));
}
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(() => readLanguage());
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <Locale.Provider value={language}>
      <Choice.Provider value={setLanguage}>{children}</Choice.Provider>
    </Locale.Provider>
  );
}
export function LanguagePicker() {
  const language = useContext(Locale);
  const choose = useContext(Choice);
  const t = useText();
  return (
    <label className="language">
      <Languages aria-hidden="true" />
      <select
        aria-label={t("语言")}
        value={language}
        onChange={(event) => {
          const next = event.currentTarget.value === "en" ? "en" : "zh-CN";
          choose(next);
          saveLanguage(next);
        }}
      >
        <option lang="zh-CN" value="zh-CN">
          简体中文
        </option>
        <option lang="en" value="en">
          English
        </option>
      </select>
    </label>
  );
}
