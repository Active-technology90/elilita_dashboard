// src/pages/VendorRegister.tsx
import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Info,
  Copy,
  Check,
  FileCheck,
  ImageIcon,
  UtensilsCrossed,
  ShoppingCart,
  Briefcase,
  RotateCcw,
} from "lucide-react";
import {
  getCategories,
  getSubCategories,
  submitVendorRegistration,
} from "../services/api";
import type { Category, SubCategory } from "../types";
import LocationPickerModal from "../components/dashboard/CompanyManagement/LocationPickerModal";
import TermsAndConditionsModal from "../components/ui/TermsAndConditionsModal";
import { ConfirmationModal } from "../components/ui/confimationModal";
import { Toast } from "../components/ui/Toast";
import { useToast } from "../hooks/useToast";
import { CustomSelect, type SelectOption } from "../components/ui/CustomSelect";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "../components/dashboard/LanguageSwitcher";

/* -------------------------------------------------------------------------- */
/*                                  TYPES                                     */
/* -------------------------------------------------------------------------- */
type Lang = "en" | "am";

/* -------------------------------------------------------------------------- */
/*                              STATIC OPTIONS                                */
/* -------------------------------------------------------------------------- */
const BUSINESS_TYPE_VALUES = [
  { value: "store", labelKey: "bizTypeStore" },
  { value: "brand", labelKey: "bizTypeBrand" },
  { value: "factory", labelKey: "bizTypeFactory" },
  { value: "service", labelKey: "bizTypeService" },
  { value: "delivery_service", labelKey: "bizTypeDelivery" },
  { value: "other", labelKey: "bizTypeOther" },
] as const;

const TAX_TYPE_VALUES = [
  { value: "none", labelKey: "taxNone" },
  { value: "vat", labelKey: "taxVat" },
  { value: "turnover_goods", labelKey: "taxTurnoverGoods" },
  { value: "turnover_services", labelKey: "taxTurnoverServices" },
] as const;

const MEAL_PERIOD_DEFS: Record<
  string,
  { id: string; name: string; name_am: string; icon: string }
> = {
  breakfast: {
    id: "breakfast",
    name: "Breakfast",
    name_am: "ቁርስ",
    icon: "coffee",
  },
  lunch: { id: "lunch", name: "Lunch", name_am: "ምሳ", icon: "sun" },
  dinner: { id: "dinner", name: "Dinner", name_am: "እራት", icon: "moon" },
};

/* -------------------------------------------------------------------------- */
/*                              TRANSLATIONS                                  */
/* -------------------------------------------------------------------------- */
const translations = {
  en: {
    /* Brand */
    brand: "Elilita",
    brandSub: "Vendor Partner Network",
    languageLabel: "Language",
    langEn: "EN",
    langAm: "አማ",

    /* Sidebar */
    registrationSteps: "Registration steps",
    statusActive: "In progress",
    statusDone: "Completed",
    statusPending: "Not started",
    overallProgress: "Overall progress",
    stepXofY: (x: number, y: number) => `Step ${x} of ${y}`,
    sidebarSecureNote:
      "Your business information and documents are securely handled during verification.",
    copyright: (year: number) => `© ${year} Elilita. All rights reserved.`,

    /* Step titles */
    step1Title: "Contact & Business",
    step2Title: "Location",
    step3Title: "Operations & Delivery",
    step4Title: "Tax & Legal",

    /* Headings */
    stepProgress: (x: number, y: number) => `Step ${x}/${y}`,
    step1Heading: "Contact & business information",
    step2Heading: "Business location",
    step3Heading: "Operations & delivery settings",
    step4Heading: "Tax & legal compliance",
    step1Sub:
      "Tell us who you are and about the business you want to register.",
    step2Sub: "Add the physical address and pin your business on the map.",
    step3Sub: "Set your order limits, delivery fees, and service preferences.",
    step4Sub:
      "Provide your tax information and upload required business documents.",

    alreadyRegistered: "Already registered?",
    signIn: "Sign in",

    /* Nav */
    previous: "Previous",
    continue: "Continue And Save",
    submitting: "Submitting...",
    submitApplication: "Submit application",
    requiredNote: "Fields marked with * are required.",
    clearAll: "Clear all",
    clearAllHint: "Clear all filled information and the saved draft",
    clearAllTitle: "Clear registration draft?",
    clearAllConfirm:
      "Clear all filled information and the saved draft? This cannot be undone.",
    clearAllConfirmBtn: "Clear all",
    cancel: "Cancel",
    draftRestoredToast:
      "We restored your draft from your last visit. Please re-attach any uploaded images or documents.",
    draftClearedToast: "Registration draft cleared.",
    /* Common */
    optional: "(Optional)",

    /* Step 1 */
    fullLegalName: "Full legal name",
    emailAddress: "Email address",
    phoneNumber: "Phone number",
    yourRole: "Your role",
    businessNameEn: "Business name (English)",
    businessNameAm: "Business name (Amharic)",
    primaryCategory: "Primary category",
    subCategory: "Sub-category",
    businessType: "Business type",
    fan: "FAN",
    businessDescription: "Business description",
    businessDescriptionAm: "Business description (Amharic)",

    phFullName: "e.g. Abebe Bikila",
    phEmail: "owner@yourcompany.com",
    phPhone: "e.g. +251 91 123 4567",
    phRole: "Owner, General Manager...",
    phBusinessName: "e.g. Bole Fresh Grocery",
    phBusinessNameAm: "የንግድ ስም",
    phCategory: "Choose a category",
    phLoadingCategories: "Loading categories...",
    phSubCategory: "Select Sub-Category...",
    phSelectCategoryFirst: "Select a category first...",
    phNoSubCategories: "No subcategories available",
    phBusinessType: "Select business type",
    phFan: "Enter FAN / device number",
    phDescription: "Briefly describe your products or services...",
    phDescriptionAm: "ስለ ንግድዎ ወይም ስለሚያቀርቡት አገልግሎት አጭር መግለጫ...",

    infoContact:
      "Make sure your contact details are correct. We will use them to communicate with you during the verification process.",

    /* Business types */
    bizTypeStore: "Retail / Wholesale Store",
    bizTypeBrand: "Brand / Manufacturer",
    bizTypeFactory: "Factory / Production",
    bizTypeService: "Service Provider",
    bizTypeDelivery: "Delivery Service",
    bizTypeOther: "Other",

    /* Seller mode */
    selectSellerType: "What type of business are you registering?",
    productSeller: "Product Seller",
    productSellerDesc: "Sell physical goods and products",
    serviceProvider: "Service Provider",
    serviceProviderDesc: "Offer services to customers",

    /* Tax types */
    taxNone: "No Tax (Exempt or below threshold)",
    taxVat: "VAT (15% - Annual turnover > 2M ETB)",
    taxTurnoverGoods: "Turnover Tax - Goods (2%)",
    taxTurnoverServices: "Turnover Tax - Services (10%)",

    /* Step 2 */
    physicalAddressEn: "Physical address (English)",
    physicalAddressAm: "Physical address (Amharic)",
    phAddressEn: "Subcity, Woreda, street name, building, floor...",
    phAddressAm: "የንግድ ቦታ አድራሻ...",
    pinLocation: "Pin your business location",
    pinLocationDesc:
      "Adding a map location helps customers find your business and improves delivery distance calculations.",
    chooseOnMap: "Choose on map",
    latitude: "Latitude",
    longitude: "Longitude",
    phLat: "e.g. 9.005401",
    phLng: "e.g. 38.788523",
    gpsAdded: "GPS coordinates added",
    noCoords: "No coordinates yet",

    /* Step 2 – brand assets */
    logoLabel: "Business logo",
    coverLabel: "Cover image",
    imageFormats: "JPG, PNG · Up to 5 MB",

    /* Step 3 – operations & delivery */
    orderSettingsTitle: "Order settings",
    orderSettingsDesc:
      "Configure the minimum and maximum order amounts your business accepts.",
    minimumOrderTotal: "Minimum order total (ETB)",
    phMinOrder: "0.00",
    maximumCodTotal: "Maximum cash-on-delivery total (ETB)",
    phMaxCod: "0.00",
    deliverySettingsTitle: "Delivery settings",
    deliverySettingsDesc:
      "Set the per-kilometer delivery fee charged to your customers.",
    deliveryFeePerKm: "Delivery fee per km (ETB)",
    phDeliveryFee: "0.00",
    serviceSettingsTitle: "Service options",
    serviceSettingsDesc:
      "Enable table service or order queue if your business offers them.",
    supportsTableService: "Enable table service",
    showOrderQueue: "Show order queue to customers",
    mealPeriodsTitle: "Meal periods",
    mealPeriodsDesc:
      "Select the meal periods during which you accept table-service orders.",
    mealBreakfast: "Breakfast",
    mealLunch: "Lunch",
    mealDinner: "Dinner",

    /* Step 4 */
    taxInfoTitle: "Tax information",
    taxInfoDesc: "Enter your official tax registration details.",
    tinNumber: "TIN number",
    phTin: "Enter your TIN number",
    taxTypeLabel: "Tax registration type",
    phTaxType: "Choose tax type",
    vatNumber: "VAT registration number",
    phVat: "e.g. VAT-1234567",
    showVatLabel: "Display VAT on customer receipts",
    businessDocsTitle: "Business documents",
    businessDocsDesc:
      "Upload clear copies of your official documents. Maximum file size is 5 MB per document.",
    tradeLicense: "Trade license / registration",
    moaDoc: "Memorandum of Association (MOA)",
    optionalForPlc: "(Optional for PLC)",
    uploadTradeLicense: "Upload trade license",
    uploadMoa: "Upload MOA document",
    fileFormats: "PDF, JPG, PNG · Up to 5 MB",
    removeFile: "Remove file",
    termsPrefix: "I confirm that I am the authorized legal representative (",
    termsMiddle:
      ") and that the information and documents provided are accurate. I have read and agree to the ",
    termsLink: "Elilita Merchant Terms & Conditions",
    termsSuffix: ".",

    /* Validation messages */
    errFullLegalName: "Full legal name is required",
    errEmailRequired: "Email address is required",
    errEmailInvalid: "Please enter a valid email address",
    errPhoneRequired: "Phone number is required",
    errPhoneInvalid:
      "Please enter a valid Ethiopian phone number (Ethio Telecom or Safaricom: +2519..., +2517..., 09..., or 07...).",
    errFanMaxLength: "FAN / Fayda number must be exactly 16 characters.",
    errBusinessName: "Business name is required",
    errCategory: "Please select a primary category",
    errSubCategory: "Please select a sub-category",
    errBusinessType: "Please select a business type",
    errAddress: "Physical business address is required",
    errTin: "Taxpayer Identification Number (TIN) is required",
    errLicenseRequired:
      "A valid Trade License / Registration Certificate file is required",
    errLicenseSize: "License file exceeds 5MB limit",
    errMoaSize: "MOA file exceeds 5MB limit",
    errLogoSize: "Logo file exceeds 5MB limit",
    errCoverSize: "Cover image exceeds 5MB limit",
    errTerms: "You must review and agree to the platform Terms and Conditions",
    errMinOrder: "Minimum order total must be 0 or greater",
    errMaxCod: "Maximum COD total must be 0 or greater",
    errDeliveryFee: "Delivery fee must be 0 or greater",
    errMealPeriods:
      "Please select at least one meal period when table service is enabled",
    errNetwork:
      "A network error occurred while submitting your application. Please check your connection and try again.",
    errBackendGeneric:
      "Please correct the errors indicated below before submitting.",

    /* Success screen */
    successBadge: "Application received",
    successTitle: "You're one step closer!",
    successBody:
      "Thank you for choosing Elilita. Your business registration application and documents have been submitted successfully and are now waiting for verification.",
    referenceLabel: "Your application reference",
    copyTitle: "Copy reference code",
    copyAria: "Copy reference code",
    copiedLabel: "Copied",
    referenceHintBefore:
      "Keep this code to refer to your application. A confirmation email has been sent to ",
    referenceHintAfter: ".",
    nextStepsTitle: "What happens next?",
    nextStep1Title: "Compliance Review",
    nextStep1Desc:
      "Our compliance team reviews your business license and documents within 24–48 business hours.",
    nextStep2Title: "Approval & Invitation",
    nextStep2Desc:
      "Once approved, you will receive an invitation email with a secure link to set your account password.",
    nextStep3Title: "Dashboard Access",
    nextStep3Desc:
      "After setting your password, access your management dashboard to add products, staff, and start selling.",
    goToSignIn: "Go to sign in",
    secureFooter: "Your information is securely handled.",

    /* Aria */
    ariaUploadTradeLicense: "Upload Trade License",
    ariaUploadMoa: "Upload MOA Document",
    ariaPrimaryCategory: "Primary Category",
    ariaSubCategory: "Sub-Category",
    ariaBusinessType: "Business type",
    ariaTaxType: "Tax Registration Type",
    ariaUploadLogo: "Upload business logo",
    ariaUploadCover: "Upload cover image",
    altLogo: "Elilita Logo",
  },
  am: {
    /* Brand */
    brand: "እልልታ",
    brandSub: "የአቅራቢ አጋር አውታረ መረብ",
    languageLabel: "ቋንቋ",
    langEn: "EN",
    langAm: "አማ",

    /* Sidebar */
    registrationSteps: "የምዝገባ ደረጃዎች",
    statusActive: "በሂደት ላይ",
    statusDone: "ተጠናቋል",
    statusPending: "አልተጀመረም",
    overallProgress: "አጠቃላይ ሂደት",
    stepXofY: (x: number, y: number) => `ደረጃ ${x} ከ ${y}`,
    sidebarSecureNote: "የንግድ መረጃዎ እና ሰነዶችዎ በማረጋገጫ ጊዜ በደህንነት ይያዛሉ።",
    copyright: (year: number) => `© ${year} እልልታ። መብቱ በህግ የተጠበቀ ነው።`,

    /* Step titles */
    step1Title: "ግንኙነት እና ንግድ",
    step2Title: "አካባቢ",
    step3Title: "አሰራር እና ማድረስ",
    step4Title: "ታክስ እና ህጋዊ",

    /* Headings */
    stepProgress: (x: number, y: number) => `ደረጃ ${x}/${y}`,
    step1Heading: "የግንኙነት እና የንግድ መረጃ",
    step2Heading: "የንግድ አካባቢ",
    step3Heading: "የአሰራር እና የማድረስ ቅንብሮች",
    step4Heading: "የታክስ እና ህጋዊ ተገዢነት",
    step1Sub: "እርስዎ ማን እንደሆኑ እና ማስመዘገብ ስለሚፈልጉት ንግድ ይንገሩን።",
    step2Sub: "አካላዊ አድራሻውን ያክሉ እና ንግድዎን በካርታ ላይ ያስቀምጡ።",
    step3Sub: "የትዕዛዝ ገደቦችዎን፣ የማድረሻ ክፍያዎችን እና የአገልግሎት ምርጫዎችን ያዘጋጁ።",
    step4Sub: "የታክስ መረጃዎን ያቅርቡ እና አስፈላጊ የንግድ ሰነዶችን ይስቀሉ።",

    alreadyRegistered: "አስቀድመው ተመዝግበዋል?",
    signIn: "ይግቡ",

    /* Nav */
    previous: "ወደኋላ",
    continue: " አስቀምጥ እና ቀጥል ",
    submitting: "በመላክ ላይ...",
    submitApplication: "ማመልከቻ አስገባ",
    requiredNote: "በ * ምልክት የተደረገባቸው መስኮች ያስፈልጋሉ።",

    /* Common */
    optional: "(አማራጭ)",

    /* Step 1 */
    fullLegalName: "ሙሉ ህጋዊ ስም",
    emailAddress: "የኢሜይል አድራሻ",
    phoneNumber: "የስልክ ቁጥር",
    yourRole: "ሚናዎ",
    businessNameEn: "የንግድ ስም (እንግሊዝኛ)",
    businessNameAm: "የንግድ ስም (አማርኛ)",
    primaryCategory: "ዋና ምድብ",
    subCategory: "ንዑስ ምድብ",
    businessType: "የንግድ አይነት",
    fan: "ፋን (FAN)",
    businessDescription: "የንግድ መግለጫ",
    businessDescriptionAm: "የንግድ መግለጫ (አማርኛ)",

    phFullName: "ለምሳሌ አበበ ቢቂላ",
    phEmail: "owner@yourcompany.com",
    phPhone: "ለምሳሌ +251 91 123 4567",
    phRole: "ባለቤት፣ ዋና ስራ አስኪያጅ...",
    phBusinessName: "ለምሳሌ ቦሌ ፍሬሽ ግሮሰሪ",
    phBusinessNameAm: "የንግድ ስም",
    phCategory: "ምድብ ይምረጡ",
    phLoadingCategories: "ምድቦች በመጫን ላይ...",
    phSubCategory: "ንዑስ ምድብ ይምረጡ...",
    phSelectCategoryFirst: "መጀመሪያ ምድብ ይምረጡ...",
    phNoSubCategories: "ንዑስ ምድቦች የሉም",
    phBusinessType: "የንግድ አይነት ይምረጡ",
    phFan: "FAN / የመሳሪያ ቁጥር ያስገቡ",
    phDescription: "ስለ ምርቶችዎ ወይም አገልግሎቶችዎ በአጭሩ ይግለጹ...",
    phDescriptionAm: "ስለ ንግድዎ ወይም ስለሚያቀርቡት አገልግሎት አጭር መግለጫ...",

    infoContact:
      "የግንኙነት ዝርዝሮችዎ ትክክል መሆናቸውን ያረጋግጡ። በማረጋገጫ ሂደት ወቅት ከእርስዎ ጋር ለመግባባት እንጠቀምባቸዋለን።",

    /* Business types */
    bizTypeStore: "ችርቻሮ / ጅምላ መደብር",
    bizTypeBrand: "ብራንድ / አምራች",
    bizTypeFactory: "ፋብሪካ / ምርት",
    bizTypeService: "አገልግሎት አቅራቢ",
    bizTypeDelivery: "የማድረሻ አገልግሎት",
    bizTypeOther: "ሌላ",

    /* Seller mode */
    selectSellerType: "ምን አይነት ንግድ ነው የሚመዘግቡት?",
    productSeller: "ምርት ሻጭ",
    productSellerDesc: "አካላዊ ምርቶችን ይሽጡ",
    serviceProvider: "አገልግሎት አቅራቢ",
    serviceProviderDesc: "ለደንበኞች አገልግሎት ይስጡ",

    /* Tax types */
    taxNone: "ታክስ የለም (ከደረጃ በታች ወይም ነፃ)",
    taxVat: "ተእታ (VAT) (15% - ዓመታዊ ገቢ > 2 ሚሊዮን ብር)",
    taxTurnoverGoods: "የሽያጭ ታክስ - ሸቀጦች (2%)",
    taxTurnoverServices: "የሽያጭ ታክስ - አገልግሎቶች (10%)",

    /* Step 2 */
    physicalAddressEn: "አካላዊ አድራሻ (እንግሊዝኛ)",
    physicalAddressAm: "አካላዊ አድራሻ (አማርኛ)",
    phAddressEn: "ክፍለ ከተማ፣ ወረዳ፣ የመንገድ ስም፣ ህንፃ፣ ፎቅ...",
    phAddressAm: "የንግድ ቦታ አድራሻ...",
    pinLocation: "የንግድ ቦታዎን ያስቀምጡ",
    pinLocationDesc:
      "የካርታ ቦታ ማከል ደንበኞች ንግድዎን እንዲያገኙ ይረዳል እና የማድረሻ ርቀት ስሌቶችን ያሻሽላል።",
    chooseOnMap: "በካርታ ላይ ይምረጡ",
    latitude: "ኬክሮስ",
    longitude: "ኬንትሮስ",
    phLat: "ለምሳሌ 9.005401",
    phLng: "ለምሳሌ 38.788523",
    gpsAdded: "የጂፒኤስ መጋጠሚያዎች ተጨምረዋል",
    noCoords: "እስካሁን መጋጠሚያ የለም",

    /* Step 2 – brand assets */
    logoLabel: "የንግድ አርማ",
    coverLabel: "የሽፋን ምስል",
    imageFormats: "JPG, PNG · እስከ 5 ሜባ",

    /* Step 3 – operations & delivery */
    orderSettingsTitle: "የትዕዛዝ ቅንብሮች",
    orderSettingsDesc: "ንግድዎ የሚቀበላቸውን ዝቅተኛ እና ከፍተኛ የትዕዛዝ መጠኖች ያዘጋጁ።",
    minimumOrderTotal: "ዝቅተኛ የትዕዛዝ ጠቅላላ (ብር)",
    phMinOrder: "0.00",
    maximumCodTotal: "ከፍተኛ የጥሬ ገንዘብ ጠቅላላ (ብር)",
    phMaxCod: "0.00",
    deliverySettingsTitle: "የማድረስ ቅንብሮች",
    deliverySettingsDesc: "ለደንበኞችዎ የሚከፈለውን የማድረሻ ክፍያ በኪሜ ያዘጋጁ።",
    deliveryFeePerKm: "የማድረሻ ክፍያ በኪሜ (ብር)",
    phDeliveryFee: "0.00",
    serviceSettingsTitle: "የአገልግሎት አማራጮች",
    serviceSettingsDesc: "ንግድዎ የጠረጴዛ አገልግሎት ወይም የትዕዛዝ ወረፋ ካቀረበ ያንቁ።",
    supportsTableService: "የጠረጴዛ አገልግሎትን አንቃ",
    showOrderQueue: "የትዕዛዝ ወረፋን ለደንበኞች አሳይ",
    mealPeriodsTitle: "የምግብ ጊዜዎች",
    mealPeriodsDesc: "የጠረጴዛ አገልግሎት ትዕዛዞችን የሚቀበሉባቸውን የምግብ ጊዜዎች ይምረጡ።",
    mealBreakfast: "ቁርስ",
    mealLunch: "ምሳ",
    mealDinner: "እራት",

    /* Step 4 */
    taxInfoTitle: "የታክስ መረጃ",
    taxInfoDesc: "የእርስዎን ኦፊሴላዊ የታክስ ምዝገባ ዝርዝሮች ያስገቡ።",
    tinNumber: "የቲን (TIN) ቁጥር",
    phTin: "የቲን ቁጥርዎን ያስገቡ",
    taxTypeLabel: "የታክስ ምዝገባ አይነት",
    phTaxType: "የታክስ አይነት ይምረጡ",
    vatNumber: "የተእታ (VAT) ምዝገባ ቁጥር",
    phVat: "ለምሳሌ VAT-1234567",
    showVatLabel: "ተእታ (VAT) በደንበኛ ደረሰኞች ላይ አሳይ",
    businessDocsTitle: "የንግድ ሰነዶች",
    businessDocsDesc:
      "የኦፊሴላዊ ሰነዶችዎን ግልጽ ቅጂዎች ይስቀሉ። ለአንድ ሰነድ ከፍተኛው የፋይል መጠን 5 ሜባ ነው።",
    tradeLicense: "የንግድ ፈቃድ / ምዝገባ",
    moaDoc: "የማህበር ስምምነት (MOA)",
    optionalForPlc: "(ለፒኤልሲ አማራጭ)",
    uploadTradeLicense: "የንግድ ፈቃድ ይስቀሉ",
    uploadMoa: "የMOA ሰነድ ይስቀሉ",
    fileFormats: "PDF, JPG, PNG · እስከ 5 ሜባ",
    removeFile: "ፋይል አስወግድ",
    termsPrefix: "እኔ ስልጣን ያለው ህጋዊ ወኪል መሆኔን (",
    termsMiddle:
      ") እና የቀረበው መረጃ እና ሰነዶች ትክክል መሆናቸውን አረጋግጣለሁ። ያነበብኩት እና ተስማምቻለሁ ",
    termsLink: "የእልልታ ነጋዴ ውሎች እና ሁኔታዎች",
    termsSuffix: "።",

    /* Validation messages */
    errFullLegalName: "ሙሉ ህጋዊ ስም ያስፈልጋል",
    errEmailRequired: "የኢሜይል አድራሻ ያስፈልጋል",
    errEmailInvalid: "እባክዎ ትክክለኛ የኢሜይል አድራሻ ያስገቡ",
    errPhoneRequired: "የስልክ ቁጥር ያስፈልጋል",
    errPhoneInvalid:
      "እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (ኢትዮ ቴሌኮም ወይም ሳፋሪኮም፡ +2519..., +2517..., 09..., ወይም 07...)።",
    errFanMaxLength: "የFAN / ፋይዳ ቁጥር በትክክል 16 ቁምፊዎች መሆን አለበት።",
    errBusinessName: "የንግድ ስም ያስፈልጋል",
    errCategory: "እባክዎ ዋና ምድብ ይምረጡ",
    errSubCategory: "እባክዎ ንዑስ ምድብ ይምረጡ",
    errBusinessType: "እባክዎ የንግድ አይነት ይምረጡ",
    errAddress: "አካላዊ የንግድ አድራሻ ያስፈልጋል",
    errTin: "የግብር ከፋይ መለያ ቁጥር (TIN) ያስፈልጋል",
    errLicenseRequired: "ትክክለኛ የንግድ ፈቃድ / የምዝገባ ሰነድ ፋይል ያስፈልጋል",
    errLicenseSize: "የፈቃድ ፋይል ከ5MB ይበልጣል",
    errMoaSize: "የMOA ፋይል ከ5MB ይበልጣል",
    errLogoSize: "የአርማ ፋይል ከ5MB ይበልጣል",
    errCoverSize: "የሽፋን ምስል ከ5MB ይበልጣል",
    errTerms: "የመድረኩን ውሎች እና ሁኔታዎች ማጤን እና መቀበል አለብዎት",
    errMinOrder: "ዝቅተኛ የትዕዛዝ ጠቅላላ 0 ወይም ከዚያ በላይ መሆን አለበት",
    errMaxCod: "ከፍተኛ የጥሬ ገንዘብ ጠቅላላ 0 ወይም ከዚያ በላይ መሆን አለበት",
    errDeliveryFee: "የማድረሻ ክፍያ 0 ወይም ከዚያ በላይ መሆን አለበት",
    errMealPeriods: "የጠረጴዛ አገልግሎት ሲነቃ ቢያንስ አንድ የምግብ ጊዜ ይምረጡ",
    errNetwork:
      "ማመልከቻዎን በሚልኩበት ጊዜ የኔትወርክ ስህተት ተከስቷል። እባክዎ ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
    errBackendGeneric: "እባክዎ ከመላክዎ በፊት ከዚህ በታች የተመለከቱትን ስህተቶች ያስተካክሉ።",

    /* Success screen */
    successBadge: "ማመልከቻ ተቀብለናል",
    successTitle: "አንድ ደረጃ ቀርበዋል!",
    successBody:
      "እልልታን ስለመረጡ እናመሰግናለን። የንግድ ምዝገባ ማመልከቻዎ እና ሰነዶችዎ በተሳካ ሁኔታ ገብተዋል እና አሁን ማረጋገጫ በመጠበቅ ላይ ናቸው።",
    referenceLabel: "የማመልከቻዎ ማጣቀሻ",
    copyTitle: "የማጣቀሻ ኮድ ቅዳ",
    copyAria: "የማጣቀሻ ኮድ ቅዳ",
    copiedLabel: "ተቀድቷል",
    referenceHintBefore: "ይህን ኮድ ማመልከቻዎን ለማመልከት ያስቀምጡ። የማረጋገጫ ኢሜይል ወደ ",
    referenceHintAfter: " ተልኳል።",
    nextStepsTitle: "ቀጣይ ምን ይሆናል?",
    nextStep1Title: "የተገዢነት ግምገማ",
    nextStep1Desc:
      "የተገዢነት ቡድናችን በ24–48 የስራ ሰዓታት ውስጥ የንግድ ፈቃድዎን እና ሰነዶችዎን ይገመግማል።",
    nextStep2Title: "ማጽደቅ እና ግብዣ",
    nextStep2Desc:
      "ከጸደቀ በኋላ፣ የመለያ ይለፍ ቃልዎን ለማዘጋጀት ደህንነቱ የተጠበቀ አገናኝ የያዘ የግብዣ ኢሜይል ይደርስዎታል።",
    nextStep3Title: "የዳሽቦርድ መዳረሻ",
    nextStep3Desc:
      "የይለፍ ቃልዎን ካዘጋጁ በኋላ፣ ምርቶችን እና ሰራተኞችን ለማከል እና ሽያጭ ለመጀመር የአስተዳደር ዳሽቦርድዎን ይድረሱ።",
    goToSignIn: "ወደ መግቢያ ይሂዱ",
    secureFooter: "መረጃዎ በደንብ ይያዛል።",

    /* Aria */
    ariaUploadTradeLicense: "የንግድ ፈቃድ ይስቀሉ",
    ariaUploadMoa: "የMOA ሰነድ ይስቀሉ",
    ariaPrimaryCategory: "ዋና ምድብ",
    ariaSubCategory: "ንዑስ ምድብ",
    ariaBusinessType: "የንግድ አይነት",
    ariaTaxType: "የታክስ ምዝገባ አይነት",
    ariaUploadLogo: "የንግድ አርማ ይስቀሉ",
    ariaUploadCover: "የሽፋን ምስል ይስቀሉ",
    altLogo: "የእልልታ አርማ",
    clearAll: "ሁሉንም አጥፋ",
    clearAllHint: "ሁሉንም የተሞሉ መረጃዎች እና የተቀመጠውን ረቂቅ አጥፋ",
    clearAllTitle: "የምዝገባ ረቂቁ ይጥፋ?",
    clearAllConfirm:
      "ሁሉንም የተሞሉ መረጃዎች እና የተቀመጠውን ረቂቅ ማጥፋት ይፈልጋሉ? ይህ መመለስ አይቻልም።",
    clearAllConfirmBtn: "ሁሉንም አጥፋ",
    cancel: "ሰርዝ",
    draftRestoredToast:
      "ያልተጠናቀቀ ምዝገባዎን ከቀድሞ ስራዎ ቀጥለናል። እባክዎ ምስሎችን እና ሰነዶችን እንደገና ያያይዙ።",
    draftClearedToast: "የምዝገባ ረቂቁ ተጠርጓል።",
  },
} as const;

type Dict = typeof translations.en;

/* -------------------------------------------------------------------------- */
/*                              STYLE HELPERS                                 */
/* -------------------------------------------------------------------------- */
const baseInput =
  "w-full h-10 rounded-lg border bg-white text-sm text-[#111827] placeholder:text-gray-400 outline-none transition-all disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400";

const inputState = (err?: string) =>
  err
    ? "border-red-300 focus:border-red-400 focus:ring-4 focus:ring-red-100"
    : "border-[#E5E7EB] focus:border-[#6750A4] focus:ring-4 focus:ring-[#6750A4]/10";
const inputCls = (err?: string, extra = "") =>
  `${baseInput} ${inputState(err)} ${extra}`;

const baseTextarea =
  "w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-gray-400 outline-none transition-all resize-none";
const textareaCls = (err?: string) => `${baseTextarea} ${inputState(err)}`;

const labelCls = "mb-1 block text-xs font-semibold text-[#111827]";
const errorCls = "mt-1 text-xs font-medium text-red-600";
const optionalCls = "ml-1 text-[11px] font-normal text-[#6B7280]";

const customSelectCls = (hasError?: boolean, disabled?: boolean) =>
  [
    "[&>button]:h-10 [&>button]:rounded-lg [&>button]:bg-white [&>button]:px-3.5 [&>button]:text-sm [&>button]:text-[#111827]",
    hasError
      ? "[&>button]:border-red-300 [&>button]:focus:border-red-400 [&>button]:focus:ring-4 [&>button]:focus:ring-red-100"
      : "[&>button]:border-[#E5E7EB] [&>button]:focus:border-[#6750A4] [&>button]:focus:ring-4 [&>button]:focus:ring-[#6750A4]/10",
    disabled
      ? "pointer-events-none [&>button]:opacity-60 [&>button]:cursor-not-allowed"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ETHIOPIAN_PHONE_REGEX = /^(?:\+251|251|0)(?:9|7)\d{8}$/;

const normalizePhone = (value: string) => value.replace(/[\s\-()]/g, "");

const isValidEthiopianPhone = (value: string) =>
  ETHIOPIAN_PHONE_REGEX.test(normalizePhone(value));
/* -------------------------------------------------------------------------- */
/*                                  COMPONENT                                 */
/* -------------------------------------------------------------------------- */
/* -------------------------------------------------------------------------- */
/*                          DRAFT PERSISTENCE                                  */
/* -------------------------------------------------------------------------- */
const DRAFT_KEY = "elilita_vendor_register_draft_v1";
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // auto-expire after 7 days

type DraftState = {
  step: number;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  signatoryName: string;
  signatoryRole: string;
  companyName: string;
  companyNameAm: string;
  selectedCategory: number | "";
  selectedSubCategory: number | "";
  businessType: string;
  sellerMode: "product" | "service" | null;
  description: string;
  descriptionAm: string;
  address: string;
  addressAm: string;
  latitude: string;
  longitude: string;
  minimumOrderTotal: string;
  maximumCodTotal: string;
  deliveryFeePerKm: string;
  supportsTableService: boolean;
  showOrderQueue: boolean;
  mealPeriods: string[];
  tinNumber: string;
  vatNumber: string;
  fanNumber: string;
  taxType: string;
  showVat: boolean;
  termsAgreed: boolean;
  savedAt: number;
};

function hasMeaningfulDraft(d: Partial<DraftState> | null): boolean {
  if (!d) return false;
  if ((d.step ?? 1) > 1) return true;
  const textFields = [
    d.contactName,
    d.contactEmail,
    d.contactPhone,
    d.signatoryName,
    d.companyName,
    d.companyNameAm,
    d.description,
    d.descriptionAm,
    d.address,
    d.addressAm,
    d.latitude,
    d.longitude,
    d.tinNumber,
    d.vatNumber,
    d.fanNumber,
  ];
  if (textFields.some((v) => typeof v === "string" && v.trim() !== "")) {
    return true;
  }
  if (d.selectedCategory !== "" && d.selectedCategory != null) return true;
  if (d.selectedSubCategory !== "" && d.selectedSubCategory != null) return true;
  if (d.signatoryRole && d.signatoryRole !== "Owner") return true;
  if (d.businessType && d.businessType !== "store") return true;
  if (d.sellerMode && d.sellerMode !== "product") return true;
  if (d.taxType && d.taxType !== "none") return true;
  if (d.minimumOrderTotal && d.minimumOrderTotal !== "0.00") return true;
  if (d.maximumCodTotal && d.maximumCodTotal !== "0.00") return true;
  if (d.deliveryFeePerKm && d.deliveryFeePerKm !== "0.00") return true;
  if (d.supportsTableService || d.showOrderQueue || d.showVat || d.termsAgreed) {
    return true;
  }
  if (Array.isArray(d.mealPeriods) && d.mealPeriods.length > 0) return true;
  return false;
}

function loadDraft(): Partial<DraftState> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftState;
    if (parsed.savedAt && Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    if (parsed.step >= 5) return null; // ⬅️ never restore the success screen
    if (!hasMeaningfulDraft(parsed)) {
      window.localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
export default function VendorRegister(): React.JSX.Element {
  const { i18n } = useTranslation();
  const currentLanguage =
    i18n.resolvedLanguage?.split("-")[0] ||
    i18n.language?.split("-")[0] ||
    "en";
  const lang: Lang = currentLanguage === "am" ? "am" : "en";
  const t = translations[lang];

  /* Toast notifications */
  const { toast, showToast } = useToast();
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);

  /* Load draft once */
  const draft = React.useMemo(() => loadDraft(), []);

  /* -------------------------------- State --------------------------------- */
  const [step, setStep] = useState<number>(() => draft?.step ?? 1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  /* Categories */
  const [categories, setCategories] = useState<Category[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState<boolean>(true);

  /* Step 1 – Contact */
  const [contactName, setContactName] = useState(
    () => draft?.contactName ?? "",
  );
  const [contactEmail, setContactEmail] = useState(
    () => draft?.contactEmail ?? "",
  );
  const [contactPhone, setContactPhone] = useState(
    () => draft?.contactPhone ?? "",
  );
  const [signatoryName, setSignatoryName] = useState(
    () => draft?.signatoryName ?? "",
  );
  const [signatoryRole, setSignatoryRole] = useState(
    () => draft?.signatoryRole ?? "Owner",
  );

  /* Step 1 – Business */
  const [companyName, setCompanyName] = useState(
    () => draft?.companyName ?? "",
  );
  const [companyNameAm, setCompanyNameAm] = useState(
    () => draft?.companyNameAm ?? "",
  );
  const [selectedCategory, setSelectedCategory] = useState<number | "">(
    () => draft?.selectedCategory ?? "",
  );
  const [selectedSubCategory, setSelectedSubCategory] = useState<number | "">(
    () => draft?.selectedSubCategory ?? "",
  );
  const [businessType, setBusinessType] = useState(
    () => draft?.businessType ?? "store",
  );
  const [sellerMode, setSellerMode] = useState<"product" | "service" | null>(
    () => draft?.sellerMode ?? "product",
  );
  const [description, setDescription] = useState(
    () => draft?.description ?? "",
  );
  const [descriptionAm, setDescriptionAm] = useState(
    () => draft?.descriptionAm ?? "",
  );

  /* Step 2 – Location */
  const [address, setAddress] = useState(() => draft?.address ?? "");
  const [addressAm, setAddressAm] = useState(() => draft?.addressAm ?? "");
  const [latitude, setLatitude] = useState<string>(() => draft?.latitude ?? "");
  const [longitude, setLongitude] = useState<string>(
    () => draft?.longitude ?? "",
  );
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const draftToastShownRef = React.useRef<boolean>(false);
  const skipAutosaveOnceRef = React.useRef<boolean>(false);
  /* Step 2 – Brand files (NOT persisted — see note below) */
  const [logo, setLogo] = useState<File | null>(null);
  const [coverImage, setCoverImage] = useState<File | null>(null);

  /* Step 3 – Operations & Delivery */
  const [minimumOrderTotal, setMinimumOrderTotal] = useState(
    () => draft?.minimumOrderTotal ?? "0.00",
  );
  const [maximumCodTotal, setMaximumCodTotal] = useState(
    () => draft?.maximumCodTotal ?? "0.00",
  );
  const [deliveryFeePerKm, setDeliveryFeePerKm] = useState(
    () => draft?.deliveryFeePerKm ?? "0.00",
  );
  const [supportsTableService, setSupportsTableService] = useState(
    () => draft?.supportsTableService ?? false,
  );
  const [showOrderQueue, setShowOrderQueue] = useState(
    () => draft?.showOrderQueue ?? false,
  );
  const [mealPeriods, setMealPeriods] = useState<string[]>(
    () => draft?.mealPeriods ?? [],
  );

  /* Step 4 – Compliance */
  const [tinNumber, setTinNumber] = useState(() => draft?.tinNumber ?? "");
  const [vatNumber, setVatNumber] = useState(() => draft?.vatNumber ?? "");
  const [fanNumber, setFanNumber] = useState(() => draft?.fanNumber ?? "");
  const [taxType, setTaxType] = useState(() => draft?.taxType ?? "none");
  const [showVat, setShowVat] = useState(() => draft?.showVat ?? false);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [moaFile, setMoaFile] = useState<File | null>(null);
  const [termsAgreed, setTermsAgreed] = useState(
    () => draft?.termsAgreed ?? false,
  );
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);

  /* Bot protection — NOT persisted */
  const [hpCompanyField, setHpCompanyField] = useState("");

  /* Success — NOT persisted */
  const [referenceCode, setReferenceCode] = useState<string>("");
  const [copiedCode, setCopiedCode] = useState(false);
  /* ------------------------- File preview URLs ---------------------------- */
  const moaPreviewUrl = React.useMemo(
    () =>
      moaFile && moaFile.type.startsWith("image/")
        ? URL.createObjectURL(moaFile)
        : null,
    [moaFile],
  );
  /* --------------------- Notify once when draft restored ------------------ */
  useEffect(() => {
    if (draft && !draftToastShownRef.current) {
      draftToastShownRef.current = true;
      showToast("info", t.draftRestoredToast);
    }
  }, [draft, showToast, t.draftRestoredToast]);

  /* ------------------------- Auto-save draft ------------------------- */
  useEffect(() => {
    if (step >= 5) return; // don't persist after success

    // If we just clicked "Clear all", skip this one save so the
    // empty draft isn't immediately written back to localStorage.
    if (skipAutosaveOnceRef.current) {
      skipAutosaveOnceRef.current = false;
      return;
    }

    const timer = setTimeout(() => {
      const data: DraftState = {
        step,
        contactName,
        contactEmail,
        contactPhone,
        signatoryName,
        signatoryRole,
        companyName,
        companyNameAm,
        selectedCategory,
        selectedSubCategory,
        businessType,
        sellerMode,
        description,
        descriptionAm,
        address,
        addressAm,
        latitude,
        longitude,
        minimumOrderTotal,
        maximumCodTotal,
        deliveryFeePerKm,
        supportsTableService,
        showOrderQueue,
        mealPeriods,
        tinNumber,
        vatNumber,
        fanNumber,
        taxType,
        showVat,
        termsAgreed,
        savedAt: Date.now(),
      };
      if (!hasMeaningfulDraft(data)) {
        try {
          window.localStorage.removeItem(DRAFT_KEY);
        } catch {
          /* ignore */
        }
        return;
      }
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
      } catch (e) {
        // quota exceeded or private mode
        console.warn("Could not persist draft:", e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    step,
    contactName,
    contactEmail,
    contactPhone,
    signatoryName,
    signatoryRole,
    companyName,
    companyNameAm,
    selectedCategory,
    selectedSubCategory,
    businessType,
    sellerMode,
    description,
    descriptionAm,
    address,
    addressAm,
    latitude,
    longitude,
    minimumOrderTotal,
    maximumCodTotal,
    deliveryFeePerKm,
    supportsTableService,
    showOrderQueue,
    mealPeriods,
    tinNumber,
    vatNumber,
    fanNumber,
    taxType,
    showVat,
    termsAgreed,
  ]);

  useEffect(() => {
    return () => {
      if (moaPreviewUrl) URL.revokeObjectURL(moaPreviewUrl);
    };
  }, [moaPreviewUrl]);

  const licensePreviewUrl = React.useMemo(
    () =>
      licenseFile && licenseFile.type.startsWith("image/")
        ? URL.createObjectURL(licenseFile)
        : null,
    [licenseFile],
  );

  useEffect(() => {
    return () => {
      if (licensePreviewUrl) URL.revokeObjectURL(licensePreviewUrl);
    };
  }, [licensePreviewUrl]);

  const logoPreviewUrl = React.useMemo(
    () =>
      logo && logo.type.startsWith("image/") ? URL.createObjectURL(logo) : null,
    [logo],
  );

  useEffect(() => {
    return () => {
      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
    };
  }, [logoPreviewUrl]);

  const coverPreviewUrl = React.useMemo(
    () =>
      coverImage && coverImage.type.startsWith("image/")
        ? URL.createObjectURL(coverImage)
        : null,
    [coverImage],
  );

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  /* ---------------------------- Load categories --------------------------- */
  useEffect(() => {
    let mounted = true;
    const fetchCats = async () => {
      try {
        setIsLoadingCategories(true);
        const res = await getCategories();
        if (mounted) {
          const list = Array.isArray(res.data)
            ? res.data
            : (res.data as any)?.results || [];
          setCategories(list);
        }
      } catch (err) {
        console.error("Failed to fetch categories:", err);
      } finally {
        if (mounted) setIsLoadingCategories(false);
      }
    };
    fetchCats();
    return () => {
      mounted = false;
    };
  }, []);

  /* --------------------------- Load subcategories ------------------------- */
  useEffect(() => {
    let mounted = true;

    if (!selectedCategory) {
      setSubCategories([]);
      setSelectedSubCategory("");
      return;
    }

    const catObj = categories.find((c) => c.id === Number(selectedCategory));
    if (!catObj) return; // categories still loading

    // ✅ Validate the restored subcategory against the REAL list,
    //    only once we actually have it. Never against an empty array.
    const applyList = (list: any[]) => {
      setSubCategories(list);
      setSelectedSubCategory((prev) => {
        if (prev === "") return prev;
        return list.some((s: any) => s.id === Number(prev)) ? prev : "";
      });
    };

    // Inline subcategories provided by the category object
    if (
      Array.isArray((catObj as any).subcategories) &&
      (catObj as any).subcategories.length > 0
    ) {
      applyList((catObj as any).subcategories);
      return;
    }

    // Otherwise fetch them
    const fetchSubCats = async () => {
      try {
        const slug = catObj?.slug;
        const res = await getSubCategories(slug);
        if (mounted) {
          const list = Array.isArray(res.data)
            ? res.data
            : (res.data as any)?.results || [];
          applyList(list); // ← validation happens here, after data arrives
        }
      } catch (err) {
        console.error("Failed to load subcategories:", err);
      }
    };
    fetchSubCats();

    return () => {
      mounted = false;
    };
  }, [selectedCategory, categories]);

  /* --------------------------- File handlers ------------------------------ */
  const handleLogoChange = (file: File | null) => {
    if (file && file.size > MAX_FILE_SIZE) {
      setFieldErrors((p) => ({ ...p, logo: t.errLogoSize }));
      return;
    }
    setFieldErrors((p) => {
      const n = { ...p };
      delete n.logo;
      return n;
    });
    setLogo(file);
  };

  const handleCoverChange = (file: File | null) => {
    if (file && file.size > MAX_FILE_SIZE) {
      setFieldErrors((p) => ({ ...p, coverImage: t.errCoverSize }));
      return;
    }
    setFieldErrors((p) => {
      const n = { ...p };
      delete n.coverImage;
      return n;
    });
    setCoverImage(file);
  };

  const toggleMealPeriod = (id: string) => {
    setMealPeriods((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  };

  /* --------------------- Seller mode toggle handler ---------------------- */
  const handleSellerModeChange = (mode: "product" | "service") => {
    setSellerMode(mode);

    if (mode === "service") {
      // Force business type to "service" and clear any prior error
      setBusinessType("service");
      setFieldErrors((p) => {
        const n = { ...p };
        delete n.businessType;
        return n;
      });
    } else if (mode === "product" && businessType === "service") {
      // "service" is hidden in product mode — reset to a valid option
      setBusinessType("store");
    }
  };

  /* ------------------------------ Validation ------------------------------ */
  const validateStep1 = () => {
    const errs: Record<string, string> = {};
    /* Contact */
    if (!contactName.trim()) errs.contactName = t.errFullLegalName;
    if (!contactEmail.trim()) {
      errs.contactEmail = t.errEmailRequired;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      errs.contactEmail = t.errEmailInvalid;
    }
    if (!contactPhone.trim()) {
      errs.contactPhone = t.errPhoneRequired;
    } else if (!isValidEthiopianPhone(contactPhone)) {
      errs.contactPhone = t.errPhoneInvalid;
    }
    /* Business */
    if (!companyName.trim()) errs.companyName = t.errBusinessName;
    if (!selectedCategory) errs.category = t.errCategory;
    if (!selectedSubCategory) errs.subCategory = t.errSubCategory;
    if (!businessType) errs.businessType = t.errBusinessType;
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep2 = () => {
    const errs: Record<string, string> = {};
    if (!address.trim()) errs.address = t.errAddress;
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep3 = () => {
    const errs: Record<string, string> = {};
    const minO = parseFloat(minimumOrderTotal || "0");
    const maxC = parseFloat(maximumCodTotal || "0");
    const dFee = parseFloat(deliveryFeePerKm || "0");
    if (Number.isNaN(minO) || minO < 0) errs.minimumOrderTotal = t.errMinOrder;
    if (Number.isNaN(maxC) || maxC < 0) errs.maximumCodTotal = t.errMaxCod;
    if (Number.isNaN(dFee) || dFee < 0)
      errs.deliveryFeePerKm = t.errDeliveryFee;
    if (supportsTableService && mealPeriods.length === 0) {
      errs.mealPeriods = t.errMealPeriods;
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep4 = () => {
    const errs: Record<string, string> = {};
    if (fanNumber.trim() && fanNumber.trim().length !== 16) {
      errs.fanNumber = t.errFanMaxLength;
    }
    if (!tinNumber.trim()) errs.tinNumber = t.errTin;
    if (!licenseFile) {
      errs.licenseFile = t.errLicenseRequired;
    } else if (licenseFile.size > MAX_FILE_SIZE) {
      errs.licenseFile = t.errLicenseSize;
    }
    if (moaFile && moaFile.size > MAX_FILE_SIZE) {
      errs.moaFile = t.errMoaSize;
    }
    if (!termsAgreed) {
      errs.termsAgreed = t.errTerms;
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  /* ------------------------------ Navigation ------------------------------ */
  const handleNextStep = () => {
    setGlobalError(null);
    if (step === 1 && validateStep1()) {
      if (!signatoryName.trim()) {
        setSignatoryName(contactName.trim());
      }
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    } else if (step === 3 && validateStep3()) {
      setStep(4);
    }
  };

  const handlePrevStep = () => {
    setGlobalError(null);
    if (step > 1) setStep(step - 1);
  };

  /* -------------------------------- Submit -------------------------------- */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep4()) return;

    try {
      setIsSubmitting(true);
      setGlobalError(null);

      const formData = new FormData();
      formData.append("contact_name", contactName.trim());
      formData.append("contact_email", contactEmail.trim().toLowerCase());
      formData.append("contact_phone", contactPhone.trim());
      formData.append(
        "terms_signatory_name",
        (signatoryName || contactName).trim(),
      );
      formData.append(
        "terms_signatory_role",
        (signatoryRole || "Owner").trim(),
      );

      formData.append("name", companyName.trim());
      if (companyNameAm.trim())
        formData.append("name_am", companyNameAm.trim());
      formData.append("category", String(selectedCategory));
      formData.append("sub_category", String(selectedSubCategory));
      formData.append("business_type", businessType);
      if (description.trim())
        formData.append("description", description.trim());
      if (descriptionAm.trim())
        formData.append("description_am", descriptionAm.trim());

      formData.append("address", address.trim());
      if (addressAm.trim()) formData.append("address_am", addressAm.trim());
      if (latitude) formData.append("latitude", latitude);
      if (longitude) formData.append("longitude", longitude);

      if (logo) formData.append("logo", logo, logo.name);
      if (coverImage)
        formData.append("cover_image", coverImage, coverImage.name);

      formData.append("minimum_order_total", minimumOrderTotal || "0.00");
      formData.append("maximum_cod_total", maximumCodTotal || "0.00");
      formData.append("delivery_fee_per_km", deliveryFeePerKm || "0.00");
      formData.append("supports_table_service", String(supportsTableService));
      formData.append("show_order_queue", String(showOrderQueue));
      if (supportsTableService && mealPeriods.length > 0) {
        const payload = mealPeriods
          .map((id) => MEAL_PERIOD_DEFS[id])
          .filter(Boolean);
        formData.append("meal_periods", JSON.stringify(payload));
      }

      formData.append("tin_number", tinNumber.trim());
      if (vatNumber.trim())
        formData.append("vat_registration_number", vatNumber.trim());
      if (fanNumber.trim()) formData.append("fan_number", fanNumber.trim());
      formData.append("tax_type", taxType);
      formData.append("show_vat", String(showVat));

      if (licenseFile) formData.append("license_file", licenseFile);
      if (moaFile) formData.append("moa_file", moaFile);

      formData.append("terms_agreed", "true");

      if (hpCompanyField) {
        formData.append("hp_company_field", hpCompanyField);
      }

      const res = await submitVendorRegistration(formData);
      setReferenceCode(res.data.reference_code || "APP-PENDING");
      setStep(5);
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
    } catch (err: any) {
      console.error("Submission failed:", err);
      const data = err.response?.data;
      if (data) {
        if (typeof data === "string") {
          setGlobalError(data);
        } else if (data.detail) {
          setGlobalError(data.detail);
        } else {
          const BACKEND_FIELD_MAP: Record<string, string> = {
            contact_name: "contactName",
            contact_email: "contactEmail",
            contact_phone: "contactPhone",
            name: "companyName",
            fan_number: "fanNumber",
            category: "category",
            sub_category: "subCategory",
            business_type: "businessType",
            address: "address",
            tin_number: "tinNumber",
            license_file: "licenseFile",
            moa_file: "moaFile",
            terms_agreed: "termsAgreed",
            logo: "logo",
            cover_image: "coverImage",
            minimum_order_total: "minimumOrderTotal",
            maximum_cod_total: "maximumCodTotal",
            delivery_fee_per_km: "deliveryFeePerKm",
            meal_periods: "mealPeriods",
          };
          const FIELD_STEP_MAP: Record<string, number> = {
            contactName: 1,
            contactEmail: 1,
            contactPhone: 1,
            companyName: 1,
            category: 1,
            subCategory: 1,
            businessType: 1,
            address: 2,
            logo: 2,
            coverImage: 2,
            minimumOrderTotal: 3,
            maximumCodTotal: 3,
            deliveryFeePerKm: 3,
            mealPeriods: 3,
            tinNumber: 4,
            fanNumber: 4,
            licenseFile: 4,
            moaFile: 4,
            termsAgreed: 4,
          };

          const errMap: Record<string, string> = {};
          const summaryMessages: string[] = [];
          let earliestStep = 4;

          Object.keys(data).forEach((key) => {
            const val = data[key];
            const msg = Array.isArray(val) ? val.join(" ") : String(val);
            const mappedKey = BACKEND_FIELD_MAP[key] || key;
            errMap[mappedKey] = msg;
            summaryMessages.push(msg);

            const targetStep = FIELD_STEP_MAP[mappedKey];
            if (targetStep && targetStep < earliestStep) {
              earliestStep = targetStep;
            }
          });

          setFieldErrors(errMap);
          setGlobalError(
            summaryMessages.length > 0
              ? summaryMessages.join(" • ")
              : t.errBackendGeneric,
          );
          if (earliestStep < step) {
            setStep(earliestStep);
          }
        }
      } else {
        setGlobalError(t.errNetwork);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyReferenceCode = () => {
    if (referenceCode) {
      navigator.clipboard.writeText(referenceCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    }
  };
  /* ------------------------------ Clear all -------------------------------- */
  const clearAll = () => {
    setIsClearModalOpen(true);
  };

  const handleConfirmClearAll = () => {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore quota / private-mode errors */
    }

    // Skip the very next autosave so an empty draft isn't written back
    skipAutosaveOnceRef.current = true;

    // Reset every field to its initial value
    setStep(1);
    setContactName("");
    setContactEmail("");
    setContactPhone("");
    setSignatoryName("");
    setSignatoryRole("Owner");
    setCompanyName("");
    setCompanyNameAm("");
    setSelectedCategory("");
    setSelectedSubCategory("");
    setBusinessType("store");
    setSellerMode("product");
    setDescription("");
    setDescriptionAm("");
    setAddress("");
    setAddressAm("");
    setLatitude("");
    setLongitude("");
    setLogo(null);
    setCoverImage(null);
    setMinimumOrderTotal("0.00");
    setMaximumCodTotal("0.00");
    setDeliveryFeePerKm("0.00");
    setSupportsTableService(false);
    setShowOrderQueue(false);
    setMealPeriods([]);
    setTinNumber("");
    setVatNumber("");
    setFanNumber("");
    setTaxType("none");
    setShowVat(false);
    setLicenseFile(null);
    setMoaFile(null);
    setTermsAgreed(false);
    setFieldErrors({});
    setGlobalError(null);
    showToast("success", t.draftClearedToast);
  };

  /* ------------------------------ Select Data ----------------------------- */
  const categoryOptions: SelectOption[] = categories.map((c) => ({
    label: c.name_am ? `${c.name} (${c.name_am})` : c.name,
    value: String(c.id),
  }));

  const subCategoryOptions: SelectOption[] = subCategories.map((sc) => ({
    label: sc.name_am ? `${sc.name} (${sc.name_am})` : sc.name,
    value: String(sc.id),
  }));
  const businessTypeOptions: SelectOption[] = BUSINESS_TYPE_VALUES.filter(
    (b) => {
      // Always hide Delivery Service
      if (b.value === "delivery_service") return false;

      // Hide Service Provider in product mode
      if (sellerMode === "product" && b.value === "service") return false;

      return true;
    },
  ).map((b) => ({
    label: t[b.labelKey as keyof Dict] as string,
    value: b.value,
  }));

  const taxTypeOptions: SelectOption[] = TAX_TYPE_VALUES.map((tx) => ({
    label: t[tx.labelKey as keyof Dict] as string,
    value: tx.value,
  }));

  const subCategoryPlaceholder = !selectedCategory
    ? t.phSelectCategoryFirst
    : subCategories.length === 0
      ? t.phNoSubCategories
      : t.phSubCategory;

  const stepTitles = [t.step1Title, t.step2Title, t.step3Title, t.step4Title];
  const stepHeadings = [
    t.step1Heading,
    t.step2Heading,
    t.step3Heading,
    t.step4Heading,
  ];
  const stepSubs = [t.step1Sub, t.step2Sub, t.step3Sub, t.step4Sub];
  const totalSteps = 4;

  const MEAL_LABEL_KEYS: Record<string, keyof Dict> = {
    breakfast: "mealBreakfast",
    lunch: "mealLunch",
    dinner: "mealDinner",
  };

  /* ------------------------------- Render --------------------------------- */
  return (
    <div className="flex min-h-screen w-full flex-col bg-[#EEF4FA] text-gray-900 selection:bg-[#6750A4]/20">
      <Toast toast={toast} />
      {step < 5 ? (
        /* =========================== FORM STAGE =========================== */
        <div className="flex min-h-screen w-full flex-col lg:h-screen lg:flex-row lg:overflow-hidden">
          {/* ==================== LEFT SIDEBAR ==================== */}
          <aside className="relative flex min-h-0 w-full min-w-0 shrink-0 flex-col overflow-x-hidden overflow-y-auto bg-[#6750A4] px-4 py-4 text-white sm:px-5 lg:h-full lg:w-[250px] lg:px-4 lg:py-4 xl:w-[270px] xl:px-5">
            <div className="pointer-events-none absolute -right-24 top-24 h-56 w-56 rounded-full border border-white/[0.08]" />
            <div className="pointer-events-none absolute -left-24 bottom-10 h-52 w-52 rounded-full border border-white/[0.08]" />
            <div className="pointer-events-none absolute -right-12 bottom-[-100px] h-56 w-56 rounded-full border border-white/[0.06]" />

            <Link
              to="/"
              className="relative z-10 flex shrink-0 items-center gap-2.5"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white">
                <img
                  src="/elilta1.jpg"
                  alt={t.altLogo}
                  className="h-full w-full object-contain p-1"
                />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-bold tracking-tight">
                  {t.brand}
                </span>
                <span className="block truncate text-[8px] font-semibold uppercase tracking-[0.15em] text-white/65">
                  {t.brandSub}
                </span>
              </span>
            </Link>

            <div className="relative z-10 mt-6 hidden min-h-0 shrink-0 lg:block">
              <div className="mb-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">
                  {t.registrationSteps}
                </p>
                <p className="mt-1 text-[11px] text-white/45">
                  Complete the steps to register your business.
                </p>
              </div>

              <div className="relative space-y-3">
                <div className="absolute bottom-7 left-[17px] top-7 w-px bg-white/20" />
                {stepTitles.map((title, idx) => {
                  const num = idx + 1;
                  const isActive = step === num;
                  const isDone = step > num;
                  return (
                    <div
                      key={num}
                      className={`relative flex items-center gap-3 rounded-xl px-2 py-2 transition-all duration-300 ${
                        isActive
                          ? "bg-white/[0.13] ring-1 ring-white/[0.12]"
                          : ""
                      }`}
                    >
                      <div
                        className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                          isDone
                            ? "border-white bg-white text-[#6750A4]"
                            : isActive
                              ? "border-white bg-white text-[#6750A4] shadow-[0_0_0_3px_rgba(255,255,255,0.14)]"
                              : "border-white/30 bg-white/[0.08] text-white/65"
                        }`}
                      >
                        {isDone ? (
                          <Check className="h-4 w-4 stroke-[2.5]" />
                        ) : (
                          <span className="text-xs font-bold">{num}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-xs font-semibold ${
                            isActive || isDone ? "text-white" : "text-white/60"
                          }`}
                        >
                          {title}
                        </p>
                        <p className="mt-0.5 text-[10px] font-medium text-white/55">
                          {isActive
                            ? t.statusActive
                            : isDone
                              ? t.statusDone
                              : t.statusPending}
                        </p>
                      </div>
                      {isActive && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden lg:block md:mt-5 rounded-xl border border-white/10 bg-white/[0.09] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-white/70">
                    {t.overallProgress}
                  </span>
                  <span className="text-xs font-bold tabular-nums text-white">
                    {Math.round((step / totalSteps) * 100)}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-500"
                    style={{ width: `${(step / totalSteps) * 100}%` }}
                  />
                </div>
                <p className="mt-2 text-[10px] text-white/60">
                  {t.stepXofY(step, totalSteps)}
                </p>
              </div>
            </div>

            <div className="relative z-10 mt-auto hidden shrink-0 border-t border-white/15 pt-3 lg:block">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/75" />
                <p className="text-[10px] leading-[1.6] text-white/70">
                  {t.sidebarSecureNote}
                </p>
              </div>
              <p className="mt-3 text-[9px] text-white/45">
                {t.copyright(new Date().getFullYear())}
              </p>
            </div>
          </aside>

          {/* ==================== RIGHT FORM AREA ==================== */}
          <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white lg:h-full lg:overflow-hidden">
            <div className="mx-auto flex h-full min-h-0 w-full max-w-full flex-1 flex-col px-3 pb-0 pt-3 sm:px-5 lg:px-6 xl:px-8">
              {/* Top bar */}
              <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#6750A4]">
                    {t.stepProgress(step, totalSteps)}
                  </p>
                  <h1 className="mt-0.5 truncate text-sm lg:text-lg font-bold tracking-tight text-[#6750A4] sm:text-xl xl:text-2xl">
                    {stepHeadings[step - 1]}
                  </h1>
                  <p className="mt-0.5 max-w-xl text-[11px] leading-5 text-gray-500 sm:text-xs">
                    {stepSubs[step - 1]}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <LanguageSwitcher />
                  <span className="hidden text-xs text-gray-500 sm:inline">
                    {t.alreadyRegistered}
                  </span>

                  {/* Clear all */}
                  <button
                    type="button"
                    onClick={clearAll}
                    title={t.clearAllHint}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.clearAll}</span>
                  </button>

                  <Link
                    to="/signin"
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:border-[#6750A4] hover:text-[#6750A4]"
                  >
                    {t.signIn}
                  </Link>
                </div>
              </div>

              {/* Global error */}
              {globalError && (
                <div className="mb-3 flex shrink-0 items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <p className="text-xs leading-5 text-red-700">
                    {globalError}
                  </p>
                </div>
              )}

              {/* Form */}
              <form
                onSubmit={
                  step === 4
                    ? handleSubmit
                    : (e) => {
                        e.preventDefault();
                        handleNextStep();
                      }
                }
                className="flex min-h-0 flex-1 flex-col"
              >
                {/* Honeypot */}
                <input
                  type="text"
                  name="hp_company_field"
                  value={hpCompanyField}
                  onChange={(e) => setHpCompanyField(e.target.value)}
                  style={{
                    position: "absolute",
                    left: "-9999px",
                    opacity: 0,
                    height: 0,
                    width: 0,
                  }}
                  tabIndex={-1}
                  autoComplete="off"
                />

                {/* Scrollable content */}
                <div className="min-h-0 flex-1 overflow-y-auto pb-5 lg:pb-6">
                  {/* ============ STEP 1 – CONTACT & BUSINESS ============ */}
                  {step === 1 && (
                    <div className="space-y-4">
                      {/* ===== Seller mode selector ===== */}

                      <div>
                        <label className={labelCls}>{t.selectSellerType}</label>

                        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                          {/* PRODUCT SELLER */}
                          <button
                            type="button"
                            onClick={() => handleSellerModeChange("product")}
                            aria-pressed={sellerMode === "product"}
                            className={`group relative flex min-w-0 items-center gap-2.5 rounded-xl border-2 p-3 text-left transition-all duration-200 sm:gap-3 sm:p-4 ${
                              sellerMode === "product"
                                ? "border-[#6750A4] bg-[#6750A4]/[0.07] shadow-[0_2px_10px_rgba(103,80,164,0.12)] ring-1 ring-[#6750A4]/10"
                                : "border-gray-200 bg-white hover:border-[#6750A4]/40 hover:bg-gray-50"
                            }`}
                          >
                            {/* Icon */}
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors sm:h-11 sm:w-11 ${
                                sellerMode === "product"
                                  ? "bg-[#6750A4] text-white shadow-sm"
                                  : "bg-gray-100 text-gray-500 group-hover:bg-[#6750A4]/10 group-hover:text-[#6750A4]"
                              }`}
                            >
                              <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5" />
                            </span>

                            {/* Content */}
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block text-xs font-bold leading-tight sm:text-sm ${
                                  sellerMode === "product"
                                    ? "text-[#6750A4]"
                                    : "text-gray-800"
                                }`}
                              >
                                {t.productSeller}
                              </span>
                              <span className="mt-1 block text-[10px] leading-snug text-gray-500 sm:text-xs">
                                {t.productSellerDesc}
                              </span>
                            </span>

                            {/* Selected Indicator */}
                            <span
                              className={`absolute right-2 top-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-all sm:right-3 sm:top-3 ${
                                sellerMode === "product"
                                  ? "scale-100 bg-[#6750A4] text-white"
                                  : "scale-90 border border-gray-300 bg-white text-transparent"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                          </button>

                          {/* SERVICE PROVIDER */}
                          <button
                            type="button"
                            onClick={() => handleSellerModeChange("service")}
                            aria-pressed={sellerMode === "service"}
                            className={`group relative flex min-w-0 items-center gap-2.5 rounded-xl border-2 p-3 text-left transition-all duration-200 sm:gap-3 sm:p-4 ${
                              sellerMode === "service"
                                ? "border-[#6750A4] bg-[#6750A4]/[0.07] shadow-[0_2px_10px_rgba(103,80,164,0.12)] ring-1 ring-[#6750A4]/10"
                                : "border-gray-200 bg-white hover:border-[#6750A4]/40 hover:bg-gray-50"
                            }`}
                          >
                            {/* Icon */}
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors sm:h-11 sm:w-11 ${
                                sellerMode === "service"
                                  ? "bg-[#6750A4] text-white shadow-sm"
                                  : "bg-gray-100 text-gray-500 group-hover:bg-[#6750A4]/10 group-hover:text-[#6750A4]"
                              }`}
                            >
                              <Briefcase className="h-4 w-4 sm:h-5 sm:w-5" />
                            </span>

                            {/* Content */}
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block text-xs font-bold leading-tight sm:text-sm ${
                                  sellerMode === "service"
                                    ? "text-[#6750A4]"
                                    : "text-gray-800"
                                }`}
                              >
                                {t.serviceProvider}
                              </span>
                              <span className="mt-1 block text-[10px] leading-snug text-gray-500 sm:text-xs">
                                {t.serviceProviderDesc}
                              </span>
                            </span>

                            {/* Selected Indicator */}
                            <span
                              className={`absolute right-2 top-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-all sm:right-3 sm:top-3 ${
                                sellerMode === "service"
                                  ? "scale-100 bg-[#6750A4] text-white"
                                  : "scale-90 border border-gray-300 bg-white text-transparent"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                        {/* Full legal name */}
                        <div>
                          <label className={labelCls}>
                            {t.fullLegalName}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                            <input
                              type="text"
                              required
                              value={contactName}
                              onChange={(e) => setContactName(e.target.value)}
                              placeholder={t.phFullName}
                              className={inputCls(
                                fieldErrors.contactName,
                                "pl-8",
                              )}
                            />
                          </div>
                          {fieldErrors.contactName && (
                            <p className={errorCls}>
                              {fieldErrors.contactName}
                            </p>
                          )}
                        </div>

                        {/* Email */}
                        <div>
                          <label className={labelCls}>
                            {t.emailAddress}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                            <input
                              type="email"
                              required
                              value={contactEmail}
                              onChange={(e) => setContactEmail(e.target.value)}
                              placeholder={t.phEmail}
                              className={inputCls(
                                fieldErrors.contactEmail,
                                "pl-10",
                              )}
                            />
                          </div>
                          {fieldErrors.contactEmail && (
                            <p className={errorCls}>
                              {fieldErrors.contactEmail}
                            </p>
                          )}
                        </div>

                        {/* Phone */}
                        <div>
                          <label className={labelCls}>
                            {t.phoneNumber}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                            <input
                              type="tel"
                              required
                              value={contactPhone}
                              onChange={(e) => setContactPhone(e.target.value)}
                              placeholder={t.phPhone}
                              className={inputCls(
                                fieldErrors.contactPhone,
                                "pl-10",
                              )}
                            />
                          </div>
                          {fieldErrors.contactPhone && (
                            <p className={errorCls}>
                              {fieldErrors.contactPhone}
                            </p>
                          )}
                        </div>

                        {/* Role */}
                        <div>
                          <label className={labelCls}>
                            {t.yourRole}
                            <span className={optionalCls}>{t.optional}</span>
                          </label>
                          <input
                            type="text"
                            value={signatoryRole}
                            onChange={(e) => setSignatoryRole(e.target.value)}
                            placeholder={t.phRole}
                            className={inputCls(undefined, "px-3")}
                          />
                        </div>

                        {/* Business name EN */}
                        <div>
                          <label className={labelCls}>
                            {t.businessNameEn}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder={t.phBusinessName}
                            className={inputCls(
                              fieldErrors.companyName,
                              "px-3",
                            )}
                          />
                          {fieldErrors.companyName && (
                            <p className={errorCls}>
                              {fieldErrors.companyName}
                            </p>
                          )}
                        </div>

                        {/* Business name AM */}
                        <div>
                          <label className={labelCls}>
                            {t.businessNameAm}
                            <span className={optionalCls}>{t.optional}</span>
                          </label>
                          <input
                            type="text"
                            value={companyNameAm}
                            onChange={(e) => setCompanyNameAm(e.target.value)}
                            placeholder={t.phBusinessNameAm}
                            className={inputCls(undefined, "px-3")}
                          />
                        </div>

                        {/* Category */}
                        <div>
                          <label className={labelCls}>
                            {t.primaryCategory}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <CustomSelect
                            value={String(selectedCategory)}
                            onChange={(val) =>
                              setSelectedCategory(Number(val) || "")
                            }
                            options={categoryOptions}
                            placeholder={
                              isLoadingCategories
                                ? t.phLoadingCategories
                                : t.phCategory
                            }
                            ariaLabel={t.ariaPrimaryCategory}
                            className={customSelectCls(
                              !!fieldErrors.category,
                              isLoadingCategories,
                            )}
                          />
                          {fieldErrors.category && (
                            <p className={errorCls}>{fieldErrors.category}</p>
                          )}
                        </div>

                        {/* Sub-category */}
                        <div>
                          <label className={labelCls}>
                            {t.subCategory}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <CustomSelect
                            value={String(selectedSubCategory)}
                            onChange={(val) =>
                              setSelectedSubCategory(Number(val) || "")
                            }
                            options={subCategoryOptions}
                            placeholder={subCategoryPlaceholder}
                            ariaLabel={t.ariaSubCategory}
                            className={customSelectCls(
                              !!fieldErrors.subCategory,
                              !selectedCategory || subCategories.length === 0,
                            )}
                          />
                          {fieldErrors.subCategory && (
                            <p className={errorCls}>
                              {fieldErrors.subCategory}
                            </p>
                          )}
                        </div>

                        {/* Business type */}
                        <div>
                          <label className={labelCls}>
                            {t.businessType}{" "}
                            <span className="text-red-500">*</span>
                          </label>

                          {sellerMode === "service" ? (
                            // Service Provider mode → dropdown is hidden, value is fixed
                            <div className="flex h-10 items-center gap-2 rounded-lg border border-[#6750A4]/30 bg-[#6750A4]/5 px-3.5 text-sm font-medium text-[#6750A4]">
                              <Briefcase className="h-4 w-4 shrink-0" />
                              <span className="truncate">
                                {t.bizTypeService}
                              </span>
                            </div>
                          ) : (
                            <CustomSelect
                              value={businessType}
                              onChange={setBusinessType}
                              options={businessTypeOptions}
                              placeholder={t.phBusinessType}
                              ariaLabel={t.ariaBusinessType}
                              maxHeight={220}
                              className={customSelectCls(
                                !!fieldErrors.businessType,
                              )}
                            />
                          )}

                          {fieldErrors.businessType && (
                            <p className={errorCls}>
                              {fieldErrors.businessType}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Descriptions (2-col) */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className={labelCls}>
                            {t.businessDescription}
                            <span className={optionalCls}>{t.optional}</span>
                          </label>
                          <textarea
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder={t.phDescription}
                            className={textareaCls()}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>
                            {t.businessDescriptionAm}
                            <span className={optionalCls}>{t.optional}</span>
                          </label>
                          <textarea
                            rows={2}
                            value={descriptionAm}
                            onChange={(e) => setDescriptionAm(e.target.value)}
                            placeholder={t.phDescriptionAm}
                            className={textareaCls()}
                          />
                        </div>
                      </div>

                      {/* Info banner */}
                      <div className="rounded-lg border border-[#6750A4]/10 bg-[#F8F7FB] p-3">
                        <div className="flex gap-2.5">
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6750A4]" />
                          <p className="text-xs leading-5 text-gray-600">
                            {t.infoContact}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ============ STEP 2 – LOCATION ============ */}
                  {step === 2 && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className={labelCls}>
                            {t.physicalAddressEn}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            rows={2}
                            required
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder={t.phAddressEn}
                            className={textareaCls(fieldErrors.address)}
                          />
                          {fieldErrors.address && (
                            <p className={errorCls}>{fieldErrors.address}</p>
                          )}
                        </div>

                        <div>
                          <label className={labelCls}>
                            {t.physicalAddressAm}
                            <span className={optionalCls}>{t.optional}</span>
                          </label>
                          <textarea
                            rows={2}
                            value={addressAm}
                            onChange={(e) => setAddressAm(e.target.value)}
                            placeholder={t.phAddressAm}
                            className={textareaCls()}
                          />
                        </div>
                      </div>

                      {/* GPS card */}
                      <div className="rounded-xl border border-gray-200 bg-white p-3 sm:p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#6750A4]/10 text-[#6750A4]">
                              <MapPin className="h-4 w-4" />
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-gray-900">
                                {t.pinLocation}
                              </h3>
                              <p className="mt-0.5 max-w-lg text-xs leading-5 text-gray-500">
                                {t.pinLocationDesc}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setIsLocationModalOpen(true)}
                            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#6750A4]/30 bg-white px-4 text-xs font-semibold text-[#6750A4] transition hover:bg-[#6750A4]/5"
                          >
                            <MapPin className="h-4 w-4" />
                            {t.chooseOnMap}
                          </button>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-gray-100 pt-3 sm:grid-cols-3">
                          <div>
                            <label className={labelCls}>{t.latitude}</label>
                            <input
                              type="text"
                              value={latitude}
                              onChange={(e) => setLatitude(e.target.value)}
                              placeholder={t.phLat}
                              className={inputCls(undefined, "px-2")}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>{t.longitude}</label>
                            <input
                              type="text"
                              value={longitude}
                              onChange={(e) => setLongitude(e.target.value)}
                              placeholder={t.phLng}
                              className={inputCls(undefined, "px-2")}
                            />
                          </div>
                          <div className="flex items-end">
                            {latitude && longitude ? (
                              <div className="flex h-10 w-full items-center gap-2 rounded-lg bg-emerald-50 px-3 text-xs font-medium text-emerald-700">
                                <CheckCircle2 className="h-4 w-4" />
                                {t.gpsAdded}
                              </div>
                            ) : (
                              <div className="flex h-10 w-full items-center gap-2 rounded-lg bg-gray-50 px-3 text-xs font-medium text-gray-400">
                                <MapPin className="h-4 w-4" />
                                {t.noCoords}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Brand files (logo, cover) */}
                      <div className="border-t border-gray-100 pt-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {/* Logo */}
                          <div>
                            <label className={labelCls}>
                              {t.logoLabel}
                              <span className={optionalCls}>{t.optional}</span>
                            </label>

                            <div
                              className={`relative flex h-[110px] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition ${
                                logo
                                  ? "border-emerald-300 bg-white"
                                  : fieldErrors.logo
                                    ? "border-red-300 bg-red-50/40"
                                    : "border-gray-200 bg-gray-50/60 hover:border-[#6750A4]/50 hover:bg-[#6750A4]/[0.03]"
                              }`}
                            >
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    handleLogoChange(e.target.files[0]);
                                  }
                                }}
                                className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                                aria-label={t.ariaUploadLogo}
                              />

                              {logo ? (
                                <>
                                  {logoPreviewUrl ? (
                                    <img
                                      src={logoPreviewUrl}
                                      alt="Business logo preview"
                                      className="h-full w-full bg-white object-contain p-1"
                                    />
                                  ) : (
                                    <div className="flex items-center gap-3">
                                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                        <FileCheck className="h-5 w-5" />
                                      </span>
                                      <div className="min-w-0">
                                        <p className="max-w-[160px] truncate text-xs font-semibold text-gray-800">
                                          {logo.name}
                                        </p>
                                        <p className="text-[10px] text-gray-500">
                                          {(logo.size / 1024 / 1024).toFixed(2)}{" "}
                                          MB
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleLogoChange(null);
                                      const input =
                                        e.currentTarget.parentElement?.querySelector(
                                          'input[type="file"]',
                                        ) as HTMLInputElement | null;
                                      if (input) input.value = "";
                                    }}
                                    className="absolute right-2 top-2 z-30 rounded-md border border-red-100 bg-white/95 px-2 py-1 text-[10px] font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
                                  >
                                    {t.removeFile}
                                  </button>
                                </>
                              ) : (
                                <div className="pointer-events-none flex items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#6750A4] shadow-sm">
                                    <ImageIcon className="h-4 w-4" />
                                  </span>
                                  <div className="text-left">
                                    <p className="text-xs font-semibold text-gray-800">
                                      {t.logoLabel}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-gray-400">
                                      {t.imageFormats}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {fieldErrors.logo && (
                              <p className={errorCls}>{fieldErrors.logo}</p>
                            )}
                          </div>

                          {/* Cover image */}
                          <div>
                            <label className={labelCls}>
                              {t.coverLabel}
                              <span className={optionalCls}>{t.optional}</span>
                            </label>

                            <div
                              className={`relative flex h-[110px] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition ${
                                coverImage
                                  ? "border-emerald-300 bg-white"
                                  : fieldErrors.coverImage
                                    ? "border-red-300 bg-red-50/40"
                                    : "border-gray-200 bg-gray-50/60 hover:border-[#6750A4]/50 hover:bg-[#6750A4]/[0.03]"
                              }`}
                            >
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    handleCoverChange(e.target.files[0]);
                                  }
                                }}
                                className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                                aria-label={t.ariaUploadCover}
                              />

                              {coverImage ? (
                                <>
                                  {coverPreviewUrl ? (
                                    <img
                                      src={coverPreviewUrl}
                                      alt="Cover image preview"
                                      className="h-full w-full bg-white object-contain p-1"
                                    />
                                  ) : (
                                    <div className="flex items-center gap-3">
                                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                        <FileCheck className="h-5 w-5" />
                                      </span>
                                      <div className="min-w-0">
                                        <p className="max-w-[160px] truncate text-xs font-semibold text-gray-800">
                                          {coverImage.name}
                                        </p>
                                        <p className="text-[10px] text-gray-500">
                                          {(
                                            coverImage.size /
                                            1024 /
                                            1024
                                          ).toFixed(2)}{" "}
                                          MB
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCoverChange(null);
                                      const input =
                                        e.currentTarget.parentElement?.querySelector(
                                          'input[type="file"]',
                                        ) as HTMLInputElement | null;
                                      if (input) input.value = "";
                                    }}
                                    className="absolute right-2 top-2 z-30 rounded-md border border-red-100 bg-white/95 px-2 py-1 text-[10px] font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
                                  >
                                    {t.removeFile}
                                  </button>
                                </>
                              ) : (
                                <div className="pointer-events-none flex items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#6750A4] shadow-sm">
                                    <ImageIcon className="h-4 w-4" />
                                  </span>
                                  <div className="text-left">
                                    <p className="text-xs font-semibold text-gray-800">
                                      {t.coverLabel}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-gray-400">
                                      {t.imageFormats}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {fieldErrors.coverImage && (
                              <p className={errorCls}>
                                {fieldErrors.coverImage}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ============ STEP 3 – OPERATIONS & DELIVERY ============ */}
                  {step === 3 && (
                    <div className="space-y-4">
                      {/* Order settings */}
                      <section className="rounded-xl border border-gray-200 bg-white p-3 sm:p-4">
                        <div className="flex items-start gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#6750A4]/10 text-[#6750A4]">
                            <ShoppingCart className="h-4 w-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-gray-900">
                              {t.orderSettingsTitle}
                            </h3>
                            <p className="mt-0.5 text-xs leading-5 text-gray-500">
                              {t.orderSettingsDesc}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label className={labelCls}>
                              {t.minimumOrderTotal}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={minimumOrderTotal}
                              onChange={(e) =>
                                setMinimumOrderTotal(e.target.value)
                              }
                              placeholder={t.phMinOrder}
                              className={inputCls(
                                fieldErrors.minimumOrderTotal,
                                "px-3",
                              )}
                            />
                            {fieldErrors.minimumOrderTotal && (
                              <p className={errorCls}>
                                {fieldErrors.minimumOrderTotal}
                              </p>
                            )}
                          </div>

                          <div>
                            <label className={labelCls}>
                              {t.maximumCodTotal}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={maximumCodTotal}
                              onChange={(e) =>
                                setMaximumCodTotal(e.target.value)
                              }
                              placeholder={t.phMaxCod}
                              className={inputCls(
                                fieldErrors.maximumCodTotal,
                                "px-3",
                              )}
                            />
                            {fieldErrors.maximumCodTotal && (
                              <p className={errorCls}>
                                {fieldErrors.maximumCodTotal}
                              </p>
                            )}
                          </div>
                          <div>
                            <label className={labelCls}>
                              {t.deliveryFeePerKm}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={deliveryFeePerKm}
                              onChange={(e) =>
                                setDeliveryFeePerKm(e.target.value)
                              }
                              placeholder={t.phDeliveryFee}
                              className={inputCls(
                                fieldErrors.deliveryFeePerKm,
                                "px-3",
                              )}
                            />
                            {fieldErrors.deliveryFeePerKm && (
                              <p className={errorCls}>
                                {fieldErrors.deliveryFeePerKm}
                              </p>
                            )}
                          </div>
                        </div>
                      </section>

                      {/* Service options */}
                      <section className="rounded-xl border border-gray-200 bg-white p-3 sm:p-4">
                        <div className="flex items-start gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#6750A4]/10 text-[#6750A4]">
                            <UtensilsCrossed className="h-4 w-4" />
                          </div>

                          <div>
                            <h3 className="text-sm font-bold text-gray-900">
                              {t.serviceSettingsTitle}
                            </h3>
                            <p className="mt-0.5 text-xs leading-5 text-gray-500">
                              {t.serviceSettingsDesc}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {/* Table service toggle */}
                          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-3 transition hover:border-[#6750A4]/40">
                            <span className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                              <UtensilsCrossed className="h-4 w-4 shrink-0 text-[#6750A4]" />
                              {t.supportsTableService}
                            </span>

                            <span
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                                supportsTableService
                                  ? "bg-[#6750A4]"
                                  : "bg-gray-300"
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition ${
                                  supportsTableService
                                    ? "translate-x-[19px]"
                                    : "translate-x-[3px]"
                                }`}
                              />

                              <input
                                type="checkbox"
                                checked={supportsTableService}
                                onChange={(e) =>
                                  setSupportsTableService(e.target.checked)
                                }
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              />
                            </span>
                          </label>

                          {/* Order queue toggle */}
                          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-3 transition hover:border-[#6750A4]/40">
                            <span className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                              <ShoppingCart className="h-4 w-4 shrink-0 text-[#6750A4]" />
                              {t.showOrderQueue}
                            </span>

                            <span
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                                showOrderQueue ? "bg-[#6750A4]" : "bg-gray-300"
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition ${
                                  showOrderQueue
                                    ? "translate-x-[19px]"
                                    : "translate-x-[3px]"
                                }`}
                              />

                              <input
                                type="checkbox"
                                checked={showOrderQueue}
                                onChange={(e) =>
                                  setShowOrderQueue(e.target.checked)
                                }
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              />
                            </span>
                          </label>
                        </div>
                      </section>

                      {/* Meal periods */}
                      <section className="rounded-xl border border-gray-200 bg-white p-3 sm:p-4">
                        <div>
                          <h3 className="text-sm font-bold text-gray-900">
                            {t.mealPeriodsTitle}
                          </h3>
                          <p className="mt-0.5 text-xs leading-5 text-gray-500">
                            {t.mealPeriodsDesc}
                          </p>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-3">
                          {Object.values(MEAL_PERIOD_DEFS).map((def) => {
                            const selected = mealPeriods.includes(def.id);
                            const labelKey = MEAL_LABEL_KEYS[def.id];
                            const label = labelKey
                              ? (t[labelKey] as string)
                              : lang === "am"
                                ? def.name_am
                                : def.name;
                            return (
                              <button
                                key={def.id}
                                type="button"
                                onClick={() => toggleMealPeriod(def.id)}
                                className={`flex h-10 items-center justify-center gap-2 rounded-lg border text-xs font-semibold transition ${
                                  selected
                                    ? "border-[#6750A4] bg-[#6750A4]/10 text-[#6750A4]"
                                    : "border-gray-200 bg-white text-gray-600 hover:border-[#6750A4]/40"
                                }`}
                              >
                                {selected ? (
                                  <Check className="h-4 w-4" />
                                ) : (
                                  <UtensilsCrossed className="h-4 w-4" />
                                )}
                                {label}
                              </button>
                            );
                          })}
                        </div>

                        {fieldErrors.mealPeriods && (
                          <p className={errorCls}>{fieldErrors.mealPeriods}</p>
                        )}
                      </section>
                    </div>
                  )}

                  {/* ============ STEP 4 – TAX & LEGAL ============ */}
                  {step === 4 && (
                    <div className="space-y-4">
                      {/* Tax information */}
                      <section className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                          {/* FAN */}
                          <div>
                            <label className={labelCls}>
                              {t.fan}
                              <span className={optionalCls}>{t.optional}</span>
                            </label>
                            <input
                              type="text"
                              maxLength={16}
                              value={fanNumber}
                              onChange={(e) => setFanNumber(e.target.value)}
                              placeholder={t.phFan}
                              className={inputCls(
                                fieldErrors.fanNumber,
                                "px-3",
                              )}
                            />
                            {fieldErrors.fanNumber && (
                              <p className={errorCls}>
                                {fieldErrors.fanNumber}
                              </p>
                            )}
                          </div>

                          {/* TIN */}
                          <div>
                            <label className={labelCls}>
                              {t.tinNumber}{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              required
                              value={tinNumber}
                              onChange={(e) => setTinNumber(e.target.value)}
                              placeholder={t.phTin}
                              className={inputCls(
                                fieldErrors.tinNumber,
                                "px-3",
                              )}
                            />
                            {fieldErrors.tinNumber && (
                              <p className={errorCls}>
                                {fieldErrors.tinNumber}
                              </p>
                            )}
                          </div>

                          {/* Tax type */}
                          <div>
                            <label className={labelCls}>
                              {t.taxTypeLabel}{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <CustomSelect
                              value={taxType}
                              onChange={setTaxType}
                              options={taxTypeOptions}
                              placeholder={t.phTaxType}
                              ariaLabel={t.ariaTaxType}
                              className={customSelectCls(false, false)}
                            />
                          </div>

                          {/* VAT (conditional) */}
                          {taxType === "vat" ? (
                            <div>
                              <label className={labelCls}>
                                {t.vatNumber}
                                <span className={optionalCls}>
                                  {t.optional}
                                </span>
                              </label>
                              <input
                                type="text"
                                value={vatNumber}
                                onChange={(e) => setVatNumber(e.target.value)}
                                placeholder={t.phVat}
                                className={inputCls(undefined, "px-3")}
                              />
                            </div>
                          ) : (
                            <div className="hidden xl:block" />
                          )}
                        </div>

                        {/* Show VAT toggle */}
                        <div className="max-w-md">
                          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5 transition hover:border-[#6750A4]/40">
                            <span className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                              <Info className="h-4 w-4 text-[#6750A4]" />
                              {t.showVatLabel}
                            </span>
                            <span
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                                showVat ? "bg-[#6750A4]" : "bg-gray-300"
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition ${
                                  showVat
                                    ? "translate-x-[19px]"
                                    : "translate-x-[3px]"
                                }`}
                              />
                              <input
                                type="checkbox"
                                checked={showVat}
                                onChange={(e) => setShowVat(e.target.checked)}
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              />
                            </span>
                          </label>
                        </div>
                      </section>

                      <div className="border-t border-gray-100" />

                      {/* Documents */}
                      <section className="space-y-2.5">
                        <div>
                          <h3 className="text-sm font-bold text-gray-900">
                            {t.businessDocsTitle}
                          </h3>
                          <p className="mt-0.5 text-xs leading-5 text-gray-500">
                            {t.businessDocsDesc}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-3 px-4 xl:grid-cols-2">
                          {/* Trade license */}
                          <div>
                            <label className={labelCls}>
                              {t.tradeLicense}{" "}
                              <span className="text-red-500">*</span>
                            </label>

                            <div
                              className={`relative flex h-[96px] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition ${
                                licenseFile
                                  ? "border-emerald-300 bg-white"
                                  : fieldErrors.licenseFile
                                    ? "border-red-300 bg-red-50/40"
                                    : "border-gray-200 bg-gray-50/60 hover:border-[#6750A4]/50 hover:bg-[#6750A4]/[0.03]"
                              }`}
                            >
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    setLicenseFile(e.target.files[0]);
                                  }
                                }}
                                className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                                aria-label={t.ariaUploadTradeLicense}
                              />

                              {licenseFile ? (
                                <>
                                  {licensePreviewUrl ? (
                                    <img
                                      src={licensePreviewUrl}
                                      alt="Trade license preview"
                                      className="h-full w-full bg-white object-contain p-1"
                                    />
                                  ) : (
                                    <div className="flex items-center gap-3">
                                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                        <FileCheck className="h-5 w-5" />
                                      </span>
                                      <div className="min-w-0">
                                        <p className="max-w-[180px] truncate text-xs font-semibold text-gray-800">
                                          {licenseFile.name}
                                        </p>
                                        <p className="text-[10px] text-gray-500">
                                          {(
                                            licenseFile.size /
                                            1024 /
                                            1024
                                          ).toFixed(2)}{" "}
                                          MB · PDF
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLicenseFile(null);
                                      const input =
                                        e.currentTarget.parentElement?.querySelector(
                                          'input[type="file"]',
                                        ) as HTMLInputElement | null;
                                      if (input) input.value = "";
                                    }}
                                    className="absolute right-2 top-2 z-30 rounded-md border border-red-100 bg-white/95 px-2 py-1 text-[10px] font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
                                  >
                                    {t.removeFile}
                                  </button>
                                </>
                              ) : (
                                <div className="pointer-events-none flex items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#6750A4] shadow-sm">
                                    <Upload className="h-4 w-4" />
                                  </span>
                                  <div className="text-left">
                                    <p className="text-xs font-semibold text-gray-800">
                                      {t.uploadTradeLicense}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-gray-400">
                                      {t.fileFormats}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {fieldErrors.licenseFile && (
                              <p className={errorCls}>
                                {fieldErrors.licenseFile}
                              </p>
                            )}
                          </div>

                          {/* MOA */}
                          <div>
                            <label className={labelCls}>
                              {t.moaDoc}
                              <span className={optionalCls}>
                                {t.optionalForPlc}
                              </span>
                            </label>

                            <div
                              className={`relative flex h-[96px] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition ${
                                moaFile
                                  ? "border-emerald-300 bg-white"
                                  : fieldErrors.moaFile
                                    ? "border-red-300 bg-red-50/40"
                                    : "border-gray-200 bg-gray-50/60 hover:border-[#6750A4]/50 hover:bg-[#6750A4]/[0.03]"
                              }`}
                            >
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    setMoaFile(e.target.files[0]);
                                  }
                                }}
                                className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                                aria-label={t.ariaUploadMoa}
                              />

                              {moaFile ? (
                                <>
                                  {moaPreviewUrl ? (
                                    <img
                                      src={moaPreviewUrl}
                                      alt="MOA document preview"
                                      className="h-full w-full bg-white object-contain p-1"
                                    />
                                  ) : (
                                    <div className="flex items-center gap-3">
                                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                        <FileCheck className="h-5 w-5" />
                                      </span>
                                      <div className="min-w-0">
                                        <p className="max-w-[180px] truncate text-xs font-semibold text-gray-800">
                                          {moaFile.name}
                                        </p>
                                        <p className="text-[10px] text-gray-500">
                                          {(moaFile.size / 1024 / 1024).toFixed(
                                            2,
                                          )}{" "}
                                          MB · PDF
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMoaFile(null);
                                      const input =
                                        e.currentTarget.parentElement?.querySelector(
                                          'input[type="file"]',
                                        ) as HTMLInputElement | null;
                                      if (input) input.value = "";
                                    }}
                                    className="absolute right-2 top-2 z-30 rounded-md border border-red-100 bg-white/95 px-2 py-1 text-[10px] font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
                                  >
                                    {t.removeFile}
                                  </button>
                                </>
                              ) : (
                                <div className="pointer-events-none flex items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#6750A4] shadow-sm">
                                    <Upload className="h-4 w-4" />
                                  </span>
                                  <div className="text-left">
                                    <p className="text-xs font-semibold text-gray-800">
                                      {t.uploadMoa}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-gray-400">
                                      {t.fileFormats}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {fieldErrors.moaFile && (
                              <p className={errorCls}>{fieldErrors.moaFile}</p>
                            )}
                          </div>
                        </div>
                      </section>

                      <div className="border-t border-gray-100" />

                      {/* Terms */}
                      <div
                        className={`rounded-lg border p-3 ${
                          fieldErrors.termsAgreed
                            ? "border-red-200 bg-red-50/50"
                            : "border-gray-200 bg-gray-50/70"
                        }`}
                      >
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={termsAgreed}
                            onChange={(e) => setTermsAgreed(e.target.checked)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-[#6750A4] focus:ring-[#6750A4]"
                          />
                          <span className="text-xs leading-5 text-gray-600">
                            {t.termsPrefix}
                            <strong className="text-gray-900">
                              {signatoryName || contactName}
                            </strong>
                            {" · "}
                            {signatoryRole || "Owner"}
                            {t.termsMiddle}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                setIsTermsModalOpen(true);
                              }}
                              className="font-semibold text-[#6750A4] underline underline-offset-2 hover:text-[#554187]"
                            >
                              {t.termsLink}
                            </button>
                            {t.termsSuffix}
                          </span>
                        </label>
                        {fieldErrors.termsAgreed && (
                          <p className="mt-2 pl-6 text-xs font-medium text-red-600">
                            {fieldErrors.termsAgreed}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* ============ NAVIGATION (pinned bottom) ============ */}
                <div className="shrink-0 border-t border-gray-100 bg-white pt-3 pb-4">
                  <div className="flex flex-row items-center justify-between gap-2.5">
                    {step > 1 ? (
                      <button
                        type="button"
                        onClick={handlePrevStep}
                        disabled={isSubmitting}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 sm:min-w-[120px]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        {t.previous}
                      </button>
                    ) : (
                      <p className="hidden text-xs text-gray-400 sm:block">
                        {t.requiredNote}
                      </p>
                    )}

                    {step < 4 ? (
                      <button
                        type="button"
                        onClick={handleNextStep}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#6750A4] px-7 text-xs font-semibold text-white transition hover:bg-[#554187] focus:outline-none focus:ring-4 focus:ring-[#6750A4]/20 sm:min-w-[150px]"
                      >
                        {t.continue}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#6750A4] px-7 text-xs font-semibold text-white transition hover:bg-[#554187] disabled:cursor-not-allowed disabled:opacity-60 sm:min-w-[190px]"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {t.submitting}
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-4 w-4" />
                            {t.submitApplication}
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </main>
        </div>
      ) : (
        /* =========================== SUCCESS STAGE =========================== */
        <div className="flex min-h-screen items-center justify-center px-4 py-10">
          <div className="w-full max-w-lg">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
              {/* Badge */}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                {t.successBadge}
              </span>

              {/* Title */}
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#6750A4]">
                {t.successTitle}
              </h1>
              <p className="mt-2 text-sm leading-6 text-gray-600">
                {t.successBody}
              </p>

              {/* Reference code */}
              <div className="mt-5 rounded-xl border border-[#6750A4]/20 bg-[#6750A4]/5 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6750A4]/80">
                  {t.referenceLabel}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="truncate font-mono text-base font-bold tracking-wider text-[#6750A4]">
                    {referenceCode}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyReferenceCode}
                    title={t.copyTitle}
                    aria-label={t.copyAria}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[#6750A4]/30 bg-white px-2.5 text-[11px] font-semibold text-[#6750A4] transition hover:bg-[#6750A4]/10"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>{t.copiedLabel}</span>
                      </>
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-5 text-gray-500">
                  {t.referenceHintBefore}
                  <strong className="text-gray-700">{contactEmail}</strong>
                  {t.referenceHintAfter}
                </p>
              </div>

              {/* Next steps */}
              <div className="mt-6">
                <h2 className="text-sm font-bold text-gray-900">
                  {t.nextStepsTitle}
                </h2>
                <ol className="mt-3 space-y-3">
                  {[
                    { title: t.nextStep1Title, desc: t.nextStep1Desc },
                    { title: t.nextStep2Title, desc: t.nextStep2Desc },
                    { title: t.nextStep3Title, desc: t.nextStep3Desc },
                  ].map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#6750A4] text-[11px] font-bold text-white">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-gray-900">
                          {s.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-5 text-gray-500">
                          {s.desc}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <LanguageSwitcher />
              {/* Go to sign in */}
              <Link
                to="/signin"
                className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#6750A4] px-5 text-xs font-semibold text-white transition hover:bg-[#554187]"
              >
                {t.goToSignIn}
                <ArrowRight className="h-4 w-4" />
              </Link>

              {/* Footer */}
              <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-gray-400">
                <ShieldCheck className="h-3 w-3" />
                {t.secureFooter}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Location picker modal */}
      {isLocationModalOpen && (
        <LocationPickerModal
          isOpen={isLocationModalOpen}
          onClose={() => setIsLocationModalOpen(false)}
          onSelect={(lat, lon) => {
            setLatitude(lat);
            setLongitude(lon);
            setIsLocationModalOpen(false);
          }}
          onSelectAddress={(addr) => {
            if (!address.trim()) {
              setAddress(addr);
            }
          }}
          initialLat={latitude}
          initialLon={longitude}
          initialAddress={address}
        />
      )}

      {/* Terms & conditions modal */}
      {isTermsModalOpen && (
        <TermsAndConditionsModal
          isOpen={isTermsModalOpen}
          onClose={() => setIsTermsModalOpen(false)}
          onAccept={() => {
            setTermsAgreed(true);
            setIsTermsModalOpen(false);
          }}
          alreadyAgreed={termsAgreed}
        />
      )}

      {/* Clear draft confirmation modal */}
      <ConfirmationModal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        onConfirm={handleConfirmClearAll}
        title={t.clearAllTitle}
        description={t.clearAllConfirm}
        confirmText={t.clearAllConfirmBtn}
        cancelText={t.cancel}
        confirmVariant="danger"
      />
    </div>
  );
}
