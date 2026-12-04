
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "../../i18n/languages";
import { storeLanguage } from "../../i18n/storage";
import {
  Check,
  ChevronDown,
  // Languages,
  LanguagesIcon,
  Loader2,
} from "lucide-react";
import { AnimatePresence, motion, type Variants } from "framer-motion";

const PRIMARY_COLOR = "#6750A4";

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  አማ: "አማርኛ",
};

const dropdownVariants: Variants = {
  hidden: {
    opacity: 0,
    y: -5,
    scale: 0.97,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.18,
      ease: [0.22, 1, 0.36, 1],
    },
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.98,
    transition: { duration: 0.12 },
  },
};

const optionVariants: Variants = {
  hidden: {
    opacity: 0,
    x: 4,
  },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.14 },
  },
};

interface DropdownPosition {
  top: number;
  left: number;
  width: number;
}

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation("dashboard");

  const [isOpen, setIsOpen] = useState(false);
  const [isChanging, setIsChanging] = useState(false);

  const [position, setPosition] =
    useState<DropdownPosition | null>(null);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentLanguage =
    i18n.resolvedLanguage?.split("-")[0] ||
    i18n.language?.split("-")[0] ||
    "en";

  const selectedLanguage = SUPPORTED_LANGUAGES.find(
    (lang) => lang.code === currentLanguage
  );

  const currentLanguageName =
    LANGUAGE_NAMES[currentLanguage] ||
    selectedLanguage?.nativeLabel ||
    "English";

  // Calculate dropdown position relative to the viewport.
  // Portal positioning prevents navbar overflow and alignment issues.
  const updatePosition = () => {
    if (!triggerRef.current || typeof window === "undefined") {
      return;
    }

    const rect = triggerRef.current.getBoundingClientRect();

    const isMobile = window.innerWidth < 640;

    const desiredWidth = isMobile ? 160 : 220;

    const width = Math.min(
      desiredWidth,
      window.innerWidth - 16
    );

    // Align dropdown's right edge with trigger's right edge.
    const left = Math.max(
      8,
      Math.min(
        rect.right - width,
        window.innerWidth - width - 8
      )
    );

    setPosition({
      top: rect.bottom + 6,
      left,
      width,
    });
  };

  // Update position when opening, resizing or scrolling.
  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleViewportChange = () => {
      updatePosition();
    };

    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen]);

  // Close when clicking outside or pressing Escape.
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;

      const clickedTrigger =
        wrapperRef.current?.contains(target);

      const clickedDropdown =
        dropdownRef.current?.contains(target);

      if (!clickedTrigger && !clickedDropdown) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener(
        "pointerdown",
        handlePointerDown
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [isOpen]);

  // Change application language.
  const handleChange = async (code: SupportedLanguage) => {
    if (code === currentLanguage || isChanging) {
      setIsOpen(false);
      return;
    }

    setIsChanging(true);

    try {
      await i18n.changeLanguage(code);
      await storeLanguage(code);

      setIsOpen(false);
    } catch (error) {
      console.error("Failed to change language:", error);
    } finally {
      setIsChanging(false);
    }
  };

  return (
    <div
      ref={wrapperRef}
      className="relative z-50 inline-flex shrink-0"
    >
      {/* LANGUAGE TRIGGER */}
      <motion.button
        ref={triggerRef}
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={isChanging}
        aria-label={t("languageSwitcher.title", {
          defaultValue: "Select language",
        })}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`
          flex h-8 sm:h-9 shrink-0
          items-center justify-center
          gap-1.5
          rounded-lg border
          px-2 sm:px-3
          whitespace-nowrap
          text-[11px] sm:text-xs
          font-semibold
          transition-all duration-200
          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#6750A4]/30
          disabled:cursor-wait disabled:opacity-60
          ${
            isOpen
              ? "border-[#6750A4]/50 bg-[#6750A4]/10 text-[#6750A4] dark:text-[#C4B5FD]"
              : "border-gray-200 bg-white text-gray-700 hover:border-[#6750A4]/40 dark:border-white/10 dark:bg-[#211b30] dark:text-gray-100"
          }
        `}
      >
      

        <span>{currentLanguageName}</span>

        <ChevronDown
          className={`
            h-3 w-3 shrink-0
            text-gray-400
            transition-transform duration-200
            ${isOpen ? "rotate-180" : ""}
          `}
        />

        {isChanging && (
          <span className="
            absolute -right-1 -top-1
            h-2.5 w-2.5 rounded-full
            bg-[#6750A4] animate-pulse
          " />
        )}
      </motion.button>

      {/* PORTAL DROPDOWN
          Rendered directly inside document.body.
          This avoids navbar positioning and overflow problems.
      */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isOpen && position && (
              <motion.div
                ref={dropdownRef}
                variants={dropdownVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                role="listbox"
                aria-busy={isChanging}
                aria-label={t("languageSwitcher.title", {
                  defaultValue: "Select language",
                })}
                style={{
                  position: "fixed",
                  top: position.top,
                  left: position.left,
                  width: position.width,
                  zIndex: 999999,
                  transformOrigin: "top right",
                }}
                className="
                  max-h-[min(45vh,260px)]
                  overflow-hidden
                  rounded-xl
                  border border-gray-200/90
                  bg-white
                  text-gray-900
                  shadow-[0_10px_35px_rgba(30,20,60,0.18)]
                  dark:border-white/10
                  dark:bg-[#211b30]
                  dark:text-white
                  dark:shadow-[0_10px_35px_rgba(0,0,0,0.4)]
                "
              >
                {/* COMPACT HEADER */}
                <div className="
                  flex items-center gap-2
                  px-2.5 py-2
                ">
                  <div className="
                    flex h-7 w-7 shrink-0
                    items-center justify-center
                    rounded-lg
                    bg-[#6750A4]/10
                    dark:bg-[#6750A4]/20
                  ">
                    <LanguagesIcon className="
                      h-3.5 w-3.5
                      text-[#6750A4]
                      dark:text-[#C4B5FD]
                    " />
                  </div>

                  <div className="min-w-0">
                    <p className="
                      truncate text-[11px]
                      font-bold
                      text-gray-900 dark:text-white
                    ">
                      {t("languageSwitcher.title", {
                        defaultValue: "Select language",
                      })}
                    </p>

                    <p className="
                      truncate text-[9px]
                      text-gray-500 dark:text-gray-400
                    ">
                      {t("languageSwitcher.description", {
                        defaultValue: "Choose your preferred language",
                      })}
                    </p>
                  </div>
                </div>

                <div className="
                  mx-2
                  border-t border-gray-100
                  dark:border-white/10
                " />

                {/* LANGUAGE OPTIONS */}
                <div className="
                  max-h-[min(32vh,160px)]
                  overflow-y-auto
                  overscroll-contain
                  p-1.5
                  space-y-0.5
                ">
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const isSelected =
                      lang.code === currentLanguage;

                    const languageName =
                      LANGUAGE_NAMES[lang.code] ||
                      lang.nativeLabel;

                    return (
                      <motion.button
                        key={lang.code}
                        variants={optionVariants}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={isChanging}
                        onClick={() => handleChange(lang.code)}
                        whileTap={
                          !isChanging
                            ? { scale: 0.98 }
                            : undefined
                        }
                        className={`
                          flex w-full
                          items-center gap-2
                          rounded-lg
                          px-2 py-1.5
                          text-left
                          transition-colors
                          disabled:cursor-wait
                          disabled:opacity-60
                          focus-visible:outline-none
                          focus-visible:ring-2
                          focus-visible:ring-[#6750A4]/40
                          ${
                            isSelected
                              ? "bg-[#6750A4]/10 dark:bg-[#6750A4]/20"
                              : "hover:bg-gray-100 dark:hover:bg-white/[0.06]"
                          }
                        `}
                      >
                        {/* LANGUAGE CODE */}
                        <span
                          className={`
                            flex h-7 w-7 shrink-0
                            items-center justify-center
                            rounded-md
                            text-[9px] font-bold
                            ${
                              isSelected
                                ? "bg-[#6750A4] text-white"
                                : "bg-gray-100 text-gray-500 dark:bg-white/[0.07] dark:text-gray-300"
                            }
                          `}
                        >
                          {lang.code.toUpperCase()}
                        </span>

                        {/* LANGUAGE NAME */}
                        <span
                          className={`
                            min-w-0 flex-1
                            truncate text-[11px]
                            ${
                              isSelected
                                ? "font-bold text-[#6750A4] dark:text-[#C4B5FD]"
                                : "font-medium text-gray-800 dark:text-gray-100"
                            }
                          `}
                        >
                          {languageName}
                        </span>

                        {/* SELECTED INDICATOR */}
                        {isSelected && (
                          <Check
                            className="
                              h-3.5 w-3.5 shrink-0
                              text-[#6750A4]
                              dark:text-[#C4B5FD]
                            "
                          />
                        )}
                      </motion.button>
                    );
                  })}
                </div>

                {/* CURRENT LANGUAGE - RIGHT ALIGNED */}
                <div className="
                  flex items-center
                  justify-end gap-1.5
                  border-t border-gray-100
                  px-2.5 py-1.5
                  dark:border-white/10
                ">
                  {isChanging && (
                    <Loader2
                      className="h-3 w-3 animate-spin"
                      style={{ color: PRIMARY_COLOR }}
                    />
                  )}

                  <span className="
                    text-right
                    text-[10px]
                    font-bold
                    text-[#6750A4]
                    dark:text-[#C4B5FD]
                  ">
                    {isChanging
                      ? t("languageSwitcher.changing", {
                          defaultValue: "Changing...",
                        })
                      : currentLanguageName}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
