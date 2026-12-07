import {
  Check,
  Clock,
  Cpu,
  Laptop,
  MapPin,
  MessageSquareText,
  Phone,
  PhoneCall,
  ReceiptText,
  RefreshCw,
  ScanSearch,
  Search,
  ShieldCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { SectionIcon } from './types';

/**
 * Icons of the process steps and the principles, in the OpenAPI enum order. A separate list
 * from the service icons: the backend checks each against its own enum.
 */
export const SECTION_ICONS: readonly { name: SectionIcon; Icon: LucideIcon }[] = [
  { name: 'phone-call', Icon: PhoneCall },
  { name: 'phone', Icon: Phone },
  { name: 'message-square-text', Icon: MessageSquareText },
  { name: 'scan-search', Icon: ScanSearch },
  { name: 'search', Icon: Search },
  { name: 'receipt-text', Icon: ReceiptText },
  { name: 'wrench', Icon: Wrench },
  { name: 'cpu', Icon: Cpu },
  { name: 'laptop', Icon: Laptop },
  { name: 'shield-check', Icon: ShieldCheck },
  { name: 'check', Icon: Check },
  { name: 'clock', Icon: Clock },
  { name: 'refresh-cw', Icon: RefreshCw },
  { name: 'map-pin', Icon: MapPin },
];
