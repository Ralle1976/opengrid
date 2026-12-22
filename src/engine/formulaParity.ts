import {
  CellError,
  EmptyValue,
  ErrorType,
  FunctionArgumentType,
  FunctionPlugin,
  HyperFormula,
} from 'hyperformula';
import { formatExcelCode } from './excelFormat';

function shiftDecimal(num: number, exp: number): number {
  if (exp === 0) return num;
  const [mantissa, baseExp = '0'] = num.toString().split('e');
  return Number(`${mantissa}e${Number(baseExp) + exp}`);
}

/** Base-10 rounding away from zero so binary float artifacts like 1.005 match Excel/Calc. */
function excelRound(num: number, places: number): number {
  const digits = Math.trunc(places);
  if (num === 0 || !Number.isFinite(num)) return num;
  const sign = num < 0 ? -1 : 1;
  const scaled = shiftDecimal(Math.abs(num), digits);
  if (!Number.isFinite(scaled)) return num;
  return sign * shiftDecimal(Math.round(scaled), -digits);
}

/**
 * Overrides HyperFormula built-ins whose default behavior diverges from Excel and LibreOffice Calc:
 * - INT: floor toward -Infinity instead of truncating toward 0
 * - ROUND: decimal-exact half-away-from-zero instead of binary float Math.round
 * - TEXT: full Excel number format rendering (%, #, date/time, padding) via SSF
 * - DATEDIF: case-insensitive unit codes ("m", "d", "y", "ym", "md", "yd")
 */
export class ExcelParityPlugin extends FunctionPlugin {
  static implementedFunctions = {
    INT: {
      method: 'intFloor',
      parameters: [{ argumentType: FunctionArgumentType.NUMBER }],
    },
    ROUND: {
      method: 'roundDecimal',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, defaultValue: 0 },
      ],
    },
    TEXT: {
      method: 'textExcel',
      parameters: [
        { argumentType: FunctionArgumentType.SCALAR },
        { argumentType: FunctionArgumentType.STRING },
      ],
    },
    DATEDIF: {
      method: 'datedifAnyCase',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER, minValue: 0 },
        { argumentType: FunctionArgumentType.NUMBER, minValue: 0 },
        { argumentType: FunctionArgumentType.STRING },
      ],
    },
  };

  intFloor(ast: Parameters<FunctionPlugin['runFunction']>[0] extends never ? never : any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('INT'), (n: number) => Math.floor(n));
  }

  roundDecimal(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('ROUND'), (num: number, places: number) =>
      excelRound(num, places)
    );
  }

  textExcel(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('TEXT'), (raw: unknown, fmt: string) => {
      let val: number | string | boolean;
      if (raw === EmptyValue) {
        val = 0;
      } else if (typeof raw === 'string') {
        const trimmed = raw.trim();
        const asNum = trimmed !== '' ? Number(trimmed) : Number.NaN;
        val = Number.isFinite(asNum) ? asNum : raw;
      } else if (typeof raw === 'number' || typeof raw === 'boolean') {
        val = raw;
      } else {
        return new CellError(ErrorType.VALUE);
      }
      if (fmt === 'General' || fmt === '') return String(val);
      const formatted = formatExcelCode(fmt, val);
      return formatted === null ? new CellError(ErrorType.VALUE) : formatted;
    });
  }

  datedifAnyCase(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('DATEDIF'),
      (startDate: number, endDate: number, unitRaw: string) => {
        if (startDate > endDate) return new CellError(ErrorType.NUM);
        const unit = unitRaw.trim().toUpperCase();
        if (unit === 'D') return Math.floor(endDate) - Math.floor(startDate);
        const start = this.dateTimeHelper.numberToSimpleDate(startDate);
        const end = this.dateTimeHelper.numberToSimpleDate(endDate);
        switch (unit) {
          case 'M':
            return (end.year - start.year) * 12 + (end.month - start.month) - (end.day < start.day ? 1 : 0);
          case 'YM':
            return (12 + (end.month - start.month) - (end.day < start.day ? 1 : 0)) % 12;
          case 'Y':
            return end.month > start.month || (end.month === start.month && end.day >= start.day)
              ? end.year - start.year
              : end.year - start.year - 1;
          case 'MD': {
            if (end.day >= start.day) return end.day - start.day;
            const prevMonth = end.month === 1 ? 12 : end.month - 1;
            const prevYear = end.month === 1 ? end.year - 1 : end.year;
            return this.dateTimeHelper.daysInMonth(prevYear, prevMonth) + end.day - start.day;
          }
          case 'YD': {
            if (end.month > start.month || (end.month === start.month && end.day >= start.day)) {
              return (
                Math.floor(endDate) -
                this.dateTimeHelper.dateToNumber({
                  year: end.year,
                  month: start.month,
                  day: start.day,
                })
              );
            }
            return (
              Math.floor(endDate) -
              Math.floor(startDate) -
              365 * (end.year - start.year - 1) -
              this.dateTimeHelper.leapYearsCount(end.year - 1) +
              this.dateTimeHelper.leapYearsCount(start.year)
            );
          }
          default:
            return new CellError(ErrorType.NUM);
        }
      }
    );
  }
}

let registered = false;

/** Registers Excel/Calc parity overrides on HyperFormula once per module graph. */
export function registerFormulaParity(): void {
  if (registered) return;
  HyperFormula.registerFunctionPlugin(ExcelParityPlugin);
  registered = true;
}
