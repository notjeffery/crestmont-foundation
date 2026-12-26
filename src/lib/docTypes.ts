export const BUCKET = "applicant-documents";
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_EXT = ["pdf", "jpg", "jpeg", "png", "heic"];
export const UPLOAD_SECTIONS = ["address", "identity", "financial", "income", "child"];

export const ADDRESS_DOCS = [
  "Utility Bill",
  "Lease Agreement",
  "Mortgage Statement",
  "Bank Statement",
  "Government Correspondence",
  "Other",
];

export const IDENTITY_DOCS = [
  "Driver's License",
  "State Identification Card",
  "Passport",
  "Permanent Resident Card",
  "Military ID",
  "Tribal Identification",
];

export const CHILD_DOCS = [
  "Birth Certificate",
  "School Enrollment Record",
  "Medicaid / Health Card",
  "Child Tax Credit / Benefit Docs",
  "Court Custody Documentation",
  "Other Official Record",
];

export const FINANCIAL_DOCS = [
  "Eviction Notice",
  "Utility Disconnect Notice",
  "Medical Bill",
  "Prescription Invoice",
  "Repair Estimate",
  "Employer Separation Letter",
  "Reduced Hours Notice",
  "Pay Stubs",
  "Other",
];

export const INCOME_DOCS = [
  "W-2",
  "Pay Stub",
  "Bank Statement",
  "Benefits Letter",
  "Unemployment",
  "Pension",
];

export const PAYMENT_METHODS = [
  "Direct payment to Applicant",
  "Direct payment to landlord",
  "Utility provider",
  "Pharmacy",
  "Grocery Vendor",
  "Childcare Provider",
  "Educational Institution",
  "Other Vendor",
];