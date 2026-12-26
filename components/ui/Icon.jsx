import {
  Activity, Award, BriefcaseBusiness, Building2, CalendarClock, CalendarRange, ClipboardCheck,
  CloudUpload, CodeXml, Database, EyeOff, FilePlus2, FileQuestionMark, FileText, FileUp, Flag,
  FolderArchive, FolderKanban, GraduationCap, Inbox, Layers, LayoutDashboard, Mail, MailWarning,
  MessageSquareText, MessagesSquare, PackageCheck, Scale, SearchCheck, Server, Sheet, ShieldCheck,
  Sparkles, UserCheck, UserCog, UserPlus, Users,
} from "lucide-react";

/** Explicit name → icon map so data files can reference icons by string without bundling every icon. */
const ICONS = {
  Activity, Award, BriefcaseBusiness, Building2, CalendarClock, CalendarRange, ClipboardCheck,
  CloudUpload, UploadCloud: CloudUpload, Code2: CodeXml, Database, EyeOff, FilePlus2,
  FileQuestion: FileQuestionMark, FileText, FileUp, Flag, FolderArchive, FolderKanban,
  GraduationCap, Inbox, Layers, LayoutDashboard, Mail, MailWarning, MessageSquareText,
  MessagesSquare, PackageCheck, Scale, SearchCheck, Server, Sheet, ShieldCheck, Sparkles,
  UserCheck, UserCog, UserPlus, Users,
};

export function Icon({ name, ...props }) {
  const Component = ICONS[name] || FileText;
  return <Component aria-hidden="true" {...props} />;
}
