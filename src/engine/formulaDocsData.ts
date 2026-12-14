// The curated entries of the function guide: every function the catalog documents
// with full bilingual descriptions and a tested example, grouped by category.
// The discovery of the remaining HyperFormula runtime functions lives in
// formulaDocs.ts beside this file.

export type FunctionCategory =
  | 'finance'
  | 'math'
  | 'stats'
  | 'logic'
  | 'text'
  | 'date'
  | 'lookup'
  | 'info'
  | 'engineering'
  | 'database';

export interface FunctionDoc {
  /** The canonical English name, the way the workbook stores it. */
  name: string;
  category: FunctionCategory;
  /** One argument per entry, in order; an empty string marks an optional argument. */
  args: string[];
  description: { en: string; de: string };
  /** A formula the catalog can insert, canonical, without the leading "=". */
  example: string;
}

export const FUNCTION_DOCS: FunctionDoc[] = [
  // ---------------------------------------------------------------- finance
  { name: 'PMT', category: 'finance', args: ['rate', 'nper', 'pv', 'fv', 'type'], description: { en: 'Periodic payment for a loan based on constant payments and rate.', de: 'Regelmäßige Kredit- oder Sparrate bei konstantem Zinssatz.' }, example: 'PMT(0.05/12,60,-20000)' },
  { name: 'FV', category: 'finance', args: ['rate', 'nper', 'pmt', 'pv', 'type'], description: { en: 'Future value of an investment with periodic constant payments.', de: 'Endwert (Zukunftswert) einer Anlage mit regelmäßigen Zahlungen.' }, example: 'FV(0.05/12,60,-100)' },
  { name: 'PV', category: 'finance', args: ['rate', 'nper', 'pmt', 'fv', 'type'], description: { en: 'Present value of a series of future periodic payments.', de: 'Barwert einer Reihe zukünftiger regelmäßiger Zahlungen.' }, example: 'PV(0.05/12,60,-100)' },
  { name: 'NPV', category: 'finance', args: ['rate', 'value1', ''], description: { en: 'Net present value of an investment from periodic cash flows.', de: 'Kapitalwert (Nettobarwert) einer Reihe periodischer Zahlungen.' }, example: 'NPV(0.1,-1000,300,400,500)' },
  { name: 'IRR', category: 'finance', args: ['values', 'guess'], description: { en: 'Internal rate of return for a series of periodic cash flows.', de: 'Interner Zinsfuß einer Reihe periodischer Cashflows.' }, example: 'IRR({-1000,300,400,500})' },
  { name: 'RATE', category: 'finance', args: ['nper', 'pmt', 'pv', 'fv', 'type', 'guess'], description: { en: 'Interest rate per period of an annuity or loan.', de: 'Zinssatz pro Zahlungsperiode für Kredit oder Rente.' }, example: 'RATE(60,-100,5000)' },
  { name: 'NPER', category: 'finance', args: ['rate', 'pmt', 'pv', 'fv', 'type'], description: { en: 'Number of payment periods for a loan or investment.', de: 'Anzahl der Zahlungsperioden bis zur Tilgung oder Zielsumme.' }, example: 'NPER(0.05/12,-100,5000)' },
  { name: 'IPMT', category: 'finance', args: ['rate', 'per', 'nper', 'pv', 'fv', 'type'], description: { en: 'Interest portion of a loan payment for a given period.', de: 'Zinsanteil einer Kreditrate in einer bestimmten Periode.' }, example: 'IPMT(0.05/12,1,60,20000)' },
  { name: 'PPMT', category: 'finance', args: ['rate', 'per', 'nper', 'pv', 'fv', 'type'], description: { en: 'Principal repayment portion of a payment for a given period.', de: 'Tilgungsanteil einer Kreditrate in einer bestimmten Periode.' }, example: 'PPMT(0.05/12,1,60,20000)' },
  { name: 'CUMIPMT', category: 'finance', args: ['rate', 'nper', 'pv', 'start', 'end', 'type'], description: { en: 'Cumulative interest paid on a loan between two periods.', de: 'Kumulierte Zinszahlungen zwischen zwei Perioden.' }, example: 'CUMIPMT(0.05/12,60,20000,1,12,0)' },
  { name: 'CUMPRINC', category: 'finance', args: ['rate', 'nper', 'pv', 'start', 'end', 'type'], description: { en: 'Cumulative principal repaid on a loan between two periods.', de: 'Kumulierte Tilgung zwischen zwei Perioden.' }, example: 'CUMPRINC(0.05/12,60,20000,1,12,0)' },
  { name: 'ISPMT', category: 'finance', args: ['rate', 'per', 'nper', 'pv'], description: { en: 'Interest paid during a specific period of a linear-amortized loan.', de: 'Zinsen für eine Periode bei gleichmäßiger Kapitaltilgung.' }, example: 'ISPMT(0.05/12,1,60,20000)' },
  { name: 'SLN', category: 'finance', args: ['cost', 'salvage', 'life'], description: { en: 'Straight-line depreciation of an asset for one period.', de: 'Lineare Abschreibung eines Anlageguts pro Periode.' }, example: 'SLN(10000,1000,6)' },
  { name: 'SYD', category: 'finance', args: ['cost', 'salvage', 'life', 'period'], description: { en: 'Sum-of-years-digits depreciation for a specified period.', de: 'Arithmetisch-degressive Abschreibung nach der digitalen Methode.' }, example: 'SYD(10000,1000,6,2)' },
  { name: 'DB', category: 'finance', args: ['cost', 'salvage', 'life', 'period', 'month'], description: { en: 'Fixed-declining balance depreciation for a specified period.', de: 'Geometrisch-degressive Abschreibung über einen Zeitraum.' }, example: 'DB(10000,1000,6,2)' },
  { name: 'DDB', category: 'finance', args: ['cost', 'salvage', 'life', 'period', 'factor'], description: { en: 'Double-declining balance depreciation for a period.', de: 'Degressive Abschreibung mit wählbarem Faktor (Standard 2).' }, example: 'DDB(10000,1000,6,2)' },
  { name: 'EFFECT', category: 'finance', args: ['nominal', 'npery'], description: { en: 'Effective annual interest rate from nominal rate and compounding periods.', de: 'Effektiver Jahreszins aus Nominalzins und Zinsperioden pro Jahr.' }, example: 'EFFECT(0.1,4)' },
  { name: 'NOMINAL', category: 'finance', args: ['effect', 'npery'], description: { en: 'Nominal annual interest rate from effective rate and compounding periods.', de: 'Nominaler Jahreszins aus Effektivzins und Perioden pro Jahr.' }, example: 'NOMINAL(0.1038,4)' },
  { name: 'DOLLARDE', category: 'finance', args: ['fractional', 'fraction'], description: { en: 'Converts a fractional price into a decimal number.', de: 'Wandelt eine Bruch-Notierung in eine Dezimalzahl um.' }, example: 'DOLLARDE(1.02,16)' },
  { name: 'DOLLARFR', category: 'finance', args: ['decimal', 'fraction'], description: { en: 'Converts a decimal price into a fractional notation.', de: 'Wandelt eine Dezimalzahl in eine Bruch-Notierung um.' }, example: 'DOLLARFR(1.125,16)' },
  { name: 'XIRR', category: 'finance', args: ['values', 'dates', 'guess'], description: { en: 'Internal rate of return for irregular cash flow dates.', de: 'Interner Zinsfuß für unregelmäßige Zahlungstermine.' }, example: 'XIRR({-1000,500,700},{DATE(2026,1,1),DATE(2026,7,1),DATE(2027,1,1)})' },
  { name: 'XNPV', category: 'finance', args: ['rate', 'values', 'dates'], description: { en: 'Net present value for irregular cash flow dates.', de: 'Kapitalwert für unregelmäßige Zahlungstermine.' }, example: 'XNPV(0.08,{-1000,500,700},{46023,46204,46388})' },
  { name: 'MIRR', category: 'finance', args: ['values', 'rate', 'reinvestRate'], description: { en: 'Modified internal rate of return with finance and reinvest rates.', de: 'Modifizierter interner Zinsfuß mit Soll- und Habenzins.' }, example: 'MIRR({-1000,300,400,500},0.08,0.1)' },
  { name: 'FVSCHEDULE', category: 'finance', args: ['pv', 'schedule'], description: { en: 'Future value of an initial principal after variable interest rates.', de: 'Endwert eines Kapitals nach einer Reihe variabler Zinssätze.' }, example: 'FVSCHEDULE(1000,{0.05,0.06})' },
  { name: 'PDURATION', category: 'finance', args: ['rate', 'pv', 'fv'], description: { en: 'Number of periods required for an investment to reach a target value.', de: 'Anzahl Perioden, bis eine Anlage einen Zielwert erreicht.' }, example: 'PDURATION(0.05,1000,2000)' },
  { name: 'RRI', category: 'finance', args: ['nper', 'pv', 'fv'], description: { en: 'Equivalent interest rate for the growth of an investment.', de: 'Äquivalenter Wachstumszinssatz einer Geldanlage.' }, example: 'RRI(10,1000,2000)' },
  { name: 'TBILLEQ', category: 'finance', args: ['settlement', 'maturity', 'discount'], description: { en: 'Bond-equivalent yield for a Treasury bill.', de: 'Anleiheäquivalente Rendite eines Schatzwechsels.' }, example: 'TBILLEQ(DATE(2026,1,1),DATE(2026,6,1),0.05)' },
  { name: 'TBILLPRICE', category: 'finance', args: ['settlement', 'maturity', 'discount'], description: { en: 'Price per $100 face value for a Treasury bill.', de: 'Kurs pro 100 Nennwert für einen Schatzwechsel.' }, example: 'TBILLPRICE(DATE(2026,1,1),DATE(2026,6,1),0.05)' },
  { name: 'TBILLYIELD', category: 'finance', args: ['settlement', 'maturity', 'price'], description: { en: 'Annualized yield for a Treasury bill.', de: 'Rendite eines Schatzwechsels aus dem Kaufkurs.' }, example: 'TBILLYIELD(DATE(2026,1,1),DATE(2026,6,1),98)' },

  // ------------------------------------------------------------------- math
  { name: 'SUM', category: 'math', args: ['number1', 'number2', ''], description: { en: 'Adds its arguments.', de: 'Addiert seine Argumente.' }, example: 'SUM(B3:B7)' },
  { name: 'SUMIF', category: 'math', args: ['range', 'criteria', 'sumRange'], description: { en: 'Adds the cells a criterion points at.', de: 'Addiert die Zellen, auf die ein Kriterium zutrifft.' }, example: 'SUMIF(B3:B10,">100")' },
  { name: 'SUMIFS', category: 'math', args: ['sumRange', 'criteriaRange', 'criteria'], description: { en: 'Adds the cells that meet several criteria.', de: 'Addiert die Zellen, die mehrere Kriterien erfüllen.' }, example: 'SUMIFS(C3:C10,B3:B10,">100")' },
  { name: 'SUMPRODUCT', category: 'math', args: ['array1', 'array2'], description: { en: 'Multiplies ranges pairwise and adds the products.', de: 'Multipliziert Bereiche paarweise und addiert die Produkte.' }, example: 'SUMPRODUCT(B3:B7,C3:C7)' },
  { name: 'PRODUCT', category: 'math', args: ['number1', 'number2'], description: { en: 'Multiplies its arguments.', de: 'Multipliziert seine Argumente.' }, example: 'PRODUCT(2,B3)' },
  { name: 'ABS', category: 'math', args: ['number'], description: { en: 'The absolute value of a number.', de: 'Der absolute Wert einer Zahl.' }, example: 'ABS(-12.5)' },
  { name: 'ROUND', category: 'math', args: ['number', 'digits'], description: { en: 'Rounds to a number of digits.', de: 'Rundet auf eine Anzahl Stellen.' }, example: 'ROUND(3.14159,2)' },
  { name: 'ROUNDUP', category: 'math', args: ['number', 'digits'], description: { en: 'Rounds away from zero.', de: 'Rundet von null weg.' }, example: 'ROUNDUP(1.21,1)' },
  { name: 'ROUNDDOWN', category: 'math', args: ['number', 'digits'], description: { en: 'Rounds towards zero.', de: 'Rundet gegen null.' }, example: 'ROUNDDOWN(1.29,1)' },
  { name: 'MROUND', category: 'math', args: ['number', 'significance'], description: { en: 'Rounds a number to the nearest multiple.', de: 'Rundet eine Zahl auf das nächste Vielfache.' }, example: 'MROUND(17,5)' },
  { name: 'TRUNC', category: 'math', args: ['number', 'digits'], description: { en: 'Truncates a number to an integer or digits.', de: 'Schneidet Nachkommastellen ohne Runden ab.' }, example: 'TRUNC(8.95,1)' },
  { name: 'INT', category: 'math', args: ['number'], description: { en: 'Rounds down to the next integer.', de: 'Rundet auf die nächstkleinere ganze Zahl.' }, example: 'INT(8.9)' },
  { name: 'MOD', category: 'math', args: ['number', 'divisor'], description: { en: 'The remainder of a division.', de: 'Der Rest einer Division.' }, example: 'MOD(10,3)' },
  { name: 'SIGN', category: 'math', args: ['number'], description: { en: 'Returns the sign of a number (-1, 0, or 1).', de: 'Liefert das Vorzeichen einer Zahl (-1, 0 oder 1).' }, example: 'SIGN(-42)' },
  { name: 'SQRT', category: 'math', args: ['number'], description: { en: 'The square root.', de: 'Die Quadratwurzel.' }, example: 'SQRT(144)' },
  { name: 'POWER', category: 'math', args: ['number', 'exponent'], description: { en: 'Raises a number to a power.', de: 'Potenziert eine Zahl.' }, example: 'POWER(2,10)' },
  { name: 'EXP', category: 'math', args: ['number'], description: { en: 'e raised to a power.', de: 'e hoch eine Zahl.' }, example: 'EXP(1)' },
  { name: 'LN', category: 'math', args: ['number'], description: { en: 'The natural logarithm.', de: 'Der natürliche Logarithmus.' }, example: 'LN(EXP(2))' },
  { name: 'LOG', category: 'math', args: ['number', 'base'], description: { en: 'The logarithm to a base.', de: 'Der Logarithmus zu einer Basis.' }, example: 'LOG(100,10)' },
  { name: 'LOG10', category: 'math', args: ['number'], description: { en: 'The base-10 logarithm of a number.', de: 'Der Zehnerlogarithmus einer Zahl.' }, example: 'LOG10(1000)' },
  { name: 'CEILING', category: 'math', args: ['number', 'significance'], description: { en: 'Rounds up to a multiple.', de: 'Rundet auf ein Vielfaches auf.' }, example: 'CEILING(4.2,1)' },
  { name: 'FLOOR', category: 'math', args: ['number', 'significance'], description: { en: 'Rounds down to a multiple.', de: 'Rundet auf ein Vielfaches ab.' }, example: 'FLOOR(4.7,1)' },
  { name: 'GCD', category: 'math', args: ['number1', 'number2'], description: { en: 'Greatest common divisor of integers.', de: 'Größter gemeinsamer Teiler ganzer Zahlen.' }, example: 'GCD(24,36)' },
  { name: 'LCM', category: 'math', args: ['number1', 'number2'], description: { en: 'Least common multiple of integers.', de: 'Kleinstes gemeinsames Vielfaches ganzer Zahlen.' }, example: 'LCM(12,18)' },
  { name: 'SUBTOTAL', category: 'math', args: ['functionNum', 'range'], description: { en: 'Calculates a subtotal in a list using a function code.', de: 'Berechnet ein Teilergebnis über eine Funktionskennzahl.' }, example: 'SUBTOTAL(9,B3:B7)' },
  { name: 'SUMSQ', category: 'math', args: ['number1', 'number2'], description: { en: 'Returns the sum of squares of its arguments.', de: 'Liefert die Summe der Quadrate der Argumente.' }, example: 'SUMSQ(3,4)' },
  { name: 'RANDBETWEEN', category: 'math', args: ['min', 'max'], description: { en: 'Returns a random integer between two bounds.', de: 'Erzeugt eine zufällige ganze Zahl zwischen zwei Grenzen.' }, example: 'RANDBETWEEN(1,100)' },

  // ------------------------------------------------------------------ stats
  { name: 'AVERAGE', category: 'stats', args: ['number1', 'number2'], description: { en: 'The arithmetic mean of its arguments.', de: 'Das arithmetische Mittel seiner Argumente.' }, example: 'AVERAGE(B3:B7)' },
  { name: 'AVERAGEIF', category: 'stats', args: ['range', 'criteria', 'averageRange'], description: { en: 'The mean of the cells a criterion points at.', de: 'Das Mittel der Zellen, auf die ein Kriterium zutrifft.' }, example: 'AVERAGEIF(B3:B10,">100")' },
  { name: 'MEDIAN', category: 'stats', args: ['number1', 'number2'], description: { en: 'The middle value of its arguments.', de: 'Der mittlere Wert seiner Argumente.' }, example: 'MEDIAN(1,2,3,4)' },
  { name: 'MIN', category: 'stats', args: ['number1', 'number2'], description: { en: 'The smallest value.', de: 'Der kleinste Wert.' }, example: 'MIN(B3:B7)' },
  { name: 'MAX', category: 'stats', args: ['number1', 'number2'], description: { en: 'The largest value.', de: 'Der größte Wert.' }, example: 'MAX(B3:B7)' },
  { name: 'MINIFS', category: 'stats', args: ['minRange', 'criteriaRange', 'criteria'], description: { en: 'Minimum value among cells matching multiple criteria.', de: 'Kleinster Wert der Zellen, die alle Kriterien erfüllen.' }, example: 'MINIFS(B3:B10,B3:B10,">30")' },
  { name: 'MAXIFS', category: 'stats', args: ['maxRange', 'criteriaRange', 'criteria'], description: { en: 'Maximum value among cells matching multiple criteria.', de: 'Größter Wert der Zellen, die alle Kriterien erfüllen.' }, example: 'MAXIFS(B3:B10,B3:B10,"<200")' },
  { name: 'COUNT', category: 'stats', args: ['value1', 'value2'], description: { en: 'Counts the numbers.', de: 'Zählt die Zahlen.' }, example: 'COUNT(B3:B7)' },
  { name: 'COUNTA', category: 'stats', args: ['value1', 'value2'], description: { en: 'Counts the cells that are not empty.', de: 'Zählt die Zellen, die nicht leer sind.' }, example: 'COUNTA(A3:A7)' },
  { name: 'COUNTBLANK', category: 'stats', args: ['range'], description: { en: 'Counts empty cells within a range.', de: 'Zählt leere Zellen in einem Bereich.' }, example: 'COUNTBLANK(A3:A10)' },
  { name: 'COUNTIF', category: 'stats', args: ['range', 'criteria'], description: { en: 'Counts the cells a criterion points at.', de: 'Zählt die Zellen, auf die ein Kriterium zutrifft.' }, example: 'COUNTIF(B3:B10,">100")' },
  { name: 'COUNTIFS', category: 'stats', args: ['criteriaRange', 'criteria'], description: { en: 'Counts the cells that meet several criteria.', de: 'Zählt die Zellen, die mehrere Kriterien erfüllen.' }, example: 'COUNTIFS(B3:B10,">100")' },
  { name: 'STDEV', category: 'stats', args: ['number1', 'number2'], description: { en: 'Estimates the standard deviation of a sample.', de: 'Schätzt die Standardabweichung einer Stichprobe.' }, example: 'STDEV(B3:B7)' },
  { name: 'STDEV.S', category: 'stats', args: ['number1', 'number2'], description: { en: 'Sample standard deviation (modern Excel name).', de: 'Stichproben-Standardabweichung (moderne Schreibweise).' }, example: 'STDEV.S(B3:B7)' },
  { name: 'STDEV.P', category: 'stats', args: ['number1', 'number2'], description: { en: 'Standard deviation across an entire population.', de: 'Standardabweichung der gesamten Grundgesamtheit.' }, example: 'STDEV.P(B3:B7)' },
  { name: 'VAR', category: 'stats', args: ['number1', 'number2'], description: { en: 'Estimates the variance of a sample.', de: 'Schätzt die Varianz einer Stichprobe.' }, example: 'VAR(B3:B7)' },
  { name: 'VAR.S', category: 'stats', args: ['number1', 'number2'], description: { en: 'Sample variance (modern Excel name).', de: 'Stichprobenvarianz (moderne Schreibweise).' }, example: 'VAR.S(B3:B7)' },
  { name: 'VAR.P', category: 'stats', args: ['number1', 'number2'], description: { en: 'Variance across an entire population.', de: 'Varianz der gesamten Grundgesamtheit.' }, example: 'VAR.P(B3:B7)' },
  { name: 'PERCENTILE', category: 'stats', args: ['array', 'k'], description: { en: 'Returns the k-th percentile of values in a range.', de: 'Liefert das k-te Quantil (Perzentil) eines Bereichs.' }, example: 'PERCENTILE(B3:B10,0.9)' },
  { name: 'PERCENTILE.INC', category: 'stats', args: ['array', 'k'], description: { en: 'Inclusive k-th percentile (0 to 1 inclusive).', de: 'Inklusives k-tes Perzentil (0 bis 1 einschließlich).' }, example: 'PERCENTILE.INC(B3:B10,0.75)' },
  { name: 'QUARTILE', category: 'stats', args: ['array', 'quart'], description: { en: 'Returns the quartile of a data set (0..4).', de: 'Liefert das Quartil einer Datenreihe (0..4).' }, example: 'QUARTILE(B3:B10,3)' },
  { name: 'LARGE', category: 'stats', args: ['array', 'k'], description: { en: 'Returns the k-th largest value in a data set.', de: 'Liefert den k-größten Wert einer Datenmenge.' }, example: 'LARGE({10,25,40,18},2)' },
  { name: 'SMALL', category: 'stats', args: ['array', 'k'], description: { en: 'Returns the k-th smallest value in a data set.', de: 'Liefert den k-kleinsten Wert einer Datenmenge.' }, example: 'SMALL({10,25,40,18},2)' },
  { name: 'CORREL', category: 'stats', args: ['array1', 'array2'], description: { en: 'Correlation coefficient between two data sets.', de: 'Korrelationskoeffizient zwischen zwei Datenreihen.' }, example: 'CORREL(B3:B10,C3:C10)' },
  { name: 'SLOPE', category: 'stats', args: ['array1', 'array2'], description: { en: 'Slope of the linear regression line.', de: 'Steigung der linearen Regressionsgeraden.' }, example: 'SLOPE(C3:C10,B3:B10)' },
  { name: 'RSQ', category: 'stats', args: ['array1', 'array2'], description: { en: 'Square of the Pearson correlation coefficient (R²).', de: 'Bestimmtheitsmaß (R²) der linearen Regression.' }, example: 'RSQ(C3:C10,B3:B10)' },
  { name: 'COVARIANCE.S', category: 'stats', args: ['array1', 'array2'], description: { en: 'Sample covariance between two data sets.', de: 'Stichproben-Kovarianz zweier Datenreihen.' }, example: 'COVARIANCE.S(B3:B10,C3:C10)' },
  { name: 'COVARIANCE.P', category: 'stats', args: ['array1', 'array2'], description: { en: 'Population covariance between two data sets.', de: 'Kovarianz der Grundgesamtheit zweier Datenreihen.' }, example: 'COVARIANCE.P(B3:B10,C3:C10)' },
  { name: 'PEARSON', category: 'stats', args: ['array1', 'array2'], description: { en: 'Pearson product-moment correlation coefficient.', de: 'Pearsonscher Produkt-Moment-Korrelationskoeffizient.' }, example: 'PEARSON(B3:B10,C3:C10)' },
  { name: 'STEYX', category: 'stats', args: ['array1', 'array2'], description: { en: 'Standard error of the predicted y-value in regression.', de: 'Standardfehler der linearen Regression.' }, example: 'STEYX(C3:C10,B3:B10)' },

  // ------------------------------------------------------------------ logic
  { name: 'IF', category: 'logic', args: ['condition', 'thenValue', 'elseValue'], description: { en: 'One value when a condition holds, another otherwise.', de: 'Ein Wert, wenn eine Bedingung gilt, sonst ein anderer.' }, example: 'IF(B3>100,"high","low")' },
  { name: 'IFS', category: 'logic', args: ['condition1', 'value1'], description: { en: 'The value of the first condition that holds.', de: 'Der Wert der ersten Bedingung, die gilt.' }, example: 'IFS(B3>1000,"A",B3>100,"B",TRUE(),"C")' },
  { name: 'IFERROR', category: 'logic', args: ['value', 'fallback'], description: { en: 'A fallback when a formula yields an error.', de: 'Ein Ersatz, wenn eine Formel einen Fehler liefert.' }, example: 'IFERROR(B3/C3,0)' },
  { name: 'IFNA', category: 'logic', args: ['value', 'fallback'], description: { en: 'Returns a fallback only when the expression evaluates to #N/A.', de: 'Liefert einen Ersatzwert speziell bei #NV (#N/A).' }, example: 'IFNA(VLOOKUP("missing",A3:C10,2,FALSE()),"N/A")' },
  { name: 'AND', category: 'logic', args: ['value1', 'value2'], description: { en: 'TRUE when every argument is true.', de: 'WAHR, wenn jedes Argument wahr ist.' }, example: 'AND(B3>0,B3<100)' },
  { name: 'OR', category: 'logic', args: ['value1', 'value2'], description: { en: 'TRUE when at least one argument is true.', de: 'WAHR, wenn mindestens ein Argument wahr ist.' }, example: 'OR(B3<0,B3>100)' },
  { name: 'XOR', category: 'logic', args: ['value1', 'value2'], description: { en: 'TRUE when an odd number of arguments is true.', de: 'WAHR, wenn eine ungerade Zahl von Argumenten wahr ist.' }, example: 'XOR(B3>0,B4>0)' },
  { name: 'NOT', category: 'logic', args: ['value'], description: { en: 'Reverses a logical value.', de: 'Kehrt einen Wahrheitswert um.' }, example: 'NOT(B3>0)' },
  { name: 'SWITCH', category: 'logic', args: ['expression', 'case1', 'result1'], description: { en: 'The result of the first matching case.', de: 'Das Ergebnis des ersten passenden Falls.' }, example: 'SWITCH(A3,"x",1,"y",2,0)' },
  { name: 'TRUE', category: 'logic', args: [], description: { en: 'Returns the logical value TRUE.', de: 'Liefert den Wahrheitswert WAHR.' }, example: 'TRUE()' },
  { name: 'FALSE', category: 'logic', args: [], description: { en: 'Returns the logical value FALSE.', de: 'Liefert den Wahrheitswert FALSCH.' }, example: 'FALSE()' },

  // ------------------------------------------------------------------- text
  { name: 'CONCATENATE', category: 'text', args: ['text1', 'text2'], description: { en: 'Joins texts into one.', de: 'Verbindet Texte zu einem.' }, example: 'CONCATENATE(A3," ",A4)' },
  { name: 'TEXTJOIN', category: 'text', args: ['delimiter', 'ignoreEmpty', 'text1', ''], description: { en: 'Joins ranges or texts with a delimiter.', de: 'Verbindet Bereiche oder Texte mit einem Trennzeichen.' }, example: 'TEXTJOIN(", ",TRUE(),A3:A5)' },
  { name: 'LEFT', category: 'text', args: ['text', 'count'], description: { en: 'The first characters of a text.', de: 'Die ersten Zeichen eines Texts.' }, example: 'LEFT(A3,3)' },
  { name: 'RIGHT', category: 'text', args: ['text', 'count'], description: { en: 'The last characters of a text.', de: 'Die letzten Zeichen eines Texts.' }, example: 'RIGHT(A3,2)' },
  { name: 'MID', category: 'text', args: ['text', 'start', 'count'], description: { en: 'Characters from the middle of a text.', de: 'Zeichen aus der Mitte eines Texts.' }, example: 'MID(A3,2,3)' },
  { name: 'LEN', category: 'text', args: ['text'], description: { en: 'The length of a text.', de: 'Die Länge eines Texts.' }, example: 'LEN(A3)' },
  { name: 'FIND', category: 'text', args: ['searchText', 'text', 'start'], description: { en: 'Case-sensitive position of one text inside another.', de: 'Position eines Suchtexts (achtet auf Groß-/Kleinschreibung).' }, example: 'FIND("e",A3)' },
  { name: 'SEARCH', category: 'text', args: ['searchText', 'text', 'start'], description: { en: 'Case-insensitive position of one text inside another.', de: 'Position eines Suchtexts (ohne Groß-/Kleinschreibung).' }, example: 'SEARCH("service",A3)' },
  { name: 'REPLACE', category: 'text', args: ['text', 'start', 'count', 'new'], description: { en: 'Replaces characters by position and length.', de: 'Ersetzt Zeichen ab einer Startposition.' }, example: 'REPLACE(A3,1,3,"ID")' },
  { name: 'EXACT', category: 'text', args: ['text1', 'text2'], description: { en: 'TRUE when two texts match exactly including case.', de: 'WAHR bei exakt identischem Text inklusive Großschreibung.' }, example: 'EXACT(A3,"Service")' },
  { name: 'LOWER', category: 'text', args: ['text'], description: { en: 'A text in lower case.', de: 'Ein Text in Kleinbuchstaben.' }, example: 'LOWER(A3)' },
  { name: 'UPPER', category: 'text', args: ['text'], description: { en: 'A text in upper case.', de: 'Ein Text in Großbuchstaben.' }, example: 'UPPER(A3)' },
  { name: 'PROPER', category: 'text', args: ['text'], description: { en: 'Capitalizes the first letter of each word.', de: 'Schreibt den Anfangsbuchstaben jedes Wortes groß.' }, example: 'PROPER("open grid")' },
  { name: 'TRIM', category: 'text', args: ['text'], description: { en: 'A text without surrounding spaces.', de: 'Ein Text ohne umgebende Leerzeichen.' }, example: 'TRIM(A3)' },
  { name: 'CLEAN', category: 'text', args: ['text'], description: { en: 'Removes non-printable characters from text.', de: 'Entfernt nicht druckbare Steuerzeichen aus einem Text.' }, example: 'CLEAN(A3)' },
  { name: 'REPT', category: 'text', args: ['text', 'count'], description: { en: 'Repeats a text a given number of times.', de: 'Wiederholt einen Text beliebig oft.' }, example: 'REPT("*",5)' },
  { name: 'SUBSTITUTE', category: 'text', args: ['text', 'old', 'new'], description: { en: 'Replaces one text inside another.', de: 'Ersetzt einen Text in einem anderen.' }, example: 'SUBSTITUTE(A3,"-"," ")' },
  { name: 'TEXT', category: 'text', args: ['value', 'format'], description: { en: 'A number as text in a number format.', de: 'Eine Zahl als Text in einem Zahlenformat.' }, example: 'TEXT(B3,"0.00")' },
  { name: 'VALUE', category: 'text', args: ['text'], description: { en: 'A number that a text holds.', de: 'Eine Zahl, die in einem Text steht.' }, example: 'VALUE("12.5")' },

  // ------------------------------------------------------------------- date
  { name: 'TODAY', category: 'date', args: [], description: { en: 'The current date.', de: 'Das heutige Datum.' }, example: 'TODAY()' },
  { name: 'NOW', category: 'date', args: [], description: { en: 'The current date and time.', de: 'Datum und Uhrzeit jetzt.' }, example: 'NOW()' },
  { name: 'YEAR', category: 'date', args: ['date'], description: { en: 'The year of a date.', de: 'Das Jahr eines Datums.' }, example: 'YEAR(TODAY())' },
  { name: 'MONTH', category: 'date', args: ['date'], description: { en: 'The month of a date.', de: 'Der Monat eines Datums.' }, example: 'MONTH(TODAY())' },
  { name: 'DAY', category: 'date', args: ['date'], description: { en: 'The day of a date.', de: 'Der Tag eines Datums.' }, example: 'DAY(TODAY())' },
  { name: 'DATE', category: 'date', args: ['year', 'month', 'day'], description: { en: 'A date from year, month and day.', de: 'Ein Datum aus Jahr, Monat und Tag.' }, example: 'DATE(2026,12,5)' },
  { name: 'DAYS', category: 'date', args: ['endDate', 'startDate'], description: { en: 'The days between two dates.', de: 'Die Tage zwischen zwei Daten.' }, example: 'DAYS(DATE(2026,12,31),TODAY())' },
  { name: 'DAYS360', category: 'date', args: ['startDate', 'endDate', 'method'], description: { en: 'Days between two dates based on a 360-day year.', de: 'Tage zwischen zwei Daten auf Basis eines 360-Tage-Jahres.' }, example: 'DAYS360(DATE(2026,1,1),DATE(2026,12,31))' },
  { name: 'WORKDAY', category: 'date', args: ['startDate', 'days', 'holidays'], description: { en: 'Date after a given number of working days.', de: 'Datum nach einer Anzahl von Arbeitstagen (ohne Wochenende).' }, example: 'WORKDAY(DATE(2026,12,1),5)' },
  { name: 'WORKDAY.INTL', category: 'date', args: ['startDate', 'days', 'weekend', 'holidays'], description: { en: 'Working day date with custom weekend days.', de: 'Arbeitstag-Datum mit frei definierbaren Wochenendtagen.' }, example: 'WORKDAY.INTL(DATE(2026,12,1),5,1)' },
  { name: 'NETWORKDAYS', category: 'date', args: ['startDate', 'endDate', 'holidays'], description: { en: 'Number of whole working days between two dates.', de: 'Anzahl der Arbeitstage zwischen Start- und Enddatum.' }, example: 'NETWORKDAYS(DATE(2026,12,1),DATE(2026,12,31))' },
  { name: 'NETWORKDAYS.INTL', category: 'date', args: ['startDate', 'endDate', 'weekend', 'holidays'], description: { en: 'Working days between two dates with custom weekends.', de: 'Arbeitstage zwischen zwei Daten mit individuellem Wochenende.' }, example: 'NETWORKDAYS.INTL(DATE(2026,12,1),DATE(2026,12,31),1)' },
  { name: 'EDATE', category: 'date', args: ['startDate', 'months'], description: { en: 'Date shifted by a given number of months.', de: 'Verschiebt ein Datum um eine Anzahl Monate.' }, example: 'EDATE(DATE(2026,1,15),3)' },
  { name: 'EOMONTH', category: 'date', args: ['startDate', 'months'], description: { en: 'Last day of the month shifted by months.', de: 'Letzter Tag des Monats vor oder nach einem Datum.' }, example: 'EOMONTH(DATE(2026,2,10),0)' },
  { name: 'DATEDIF', category: 'date', args: ['startDate', 'endDate', 'unit'], description: { en: 'Difference between two dates in days, months, or years.', de: 'Abstand zweier Daten in Tagen ("D"), Monaten ("M") oder Jahren ("Y").' }, example: 'DATEDIF(DATE(2026,1,1),DATE(2026,12,31),"D")' },
  { name: 'WEEKDAY', category: 'date', args: ['date', 'type'], description: { en: 'Day of the week as a number (1..7).', de: 'Wochentag eines Datums als Zahl (1..7).' }, example: 'WEEKDAY(DATE(2026,12,12),2)' },
  { name: 'WEEKNUM', category: 'date', args: ['date', 'type'], description: { en: 'Calendar week number of the year.', de: 'Kalenderwoche eines Datums.' }, example: 'WEEKNUM(DATE(2026,12,12),21)' },
  { name: 'ISOWEEKNUM', category: 'date', args: ['date'], description: { en: 'ISO 8601 week number of the year.', de: 'ISO-Kalenderwoche eines Datums.' }, example: 'ISOWEEKNUM(DATE(2026,12,12))' },
  { name: 'YEARFRAC', category: 'date', args: ['startDate', 'endDate', 'basis'], description: { en: 'Fraction of the year represented by two dates.', de: 'Jahresanteil zwischen zwei Daten nach Zinskonvention.' }, example: 'YEARFRAC(DATE(2026,1,1),DATE(2026,7,1),1)' },
  { name: 'TIME', category: 'date', args: ['hour', 'minute', 'second'], description: { en: 'Decimal time value from hour, minute, and second.', de: 'Uhrzeit-Wert aus Stunde, Minute und Sekunde.' }, example: 'TIME(14,30,0)' },
  { name: 'HOUR', category: 'date', args: ['time'], description: { en: 'Hour component (0..23) of a time value.', de: 'Stunde (0..23) einer Uhrzeit.' }, example: 'HOUR(TIME(14,30,0))' },
  { name: 'MINUTE', category: 'date', args: ['time'], description: { en: 'Minute component (0..59) of a time value.', de: 'Minute (0..59) einer Uhrzeit.' }, example: 'MINUTE(TIME(14,30,0))' },

  // ----------------------------------------------------------------- lookup
  { name: 'XLOOKUP', category: 'lookup', args: ['searchKey', 'lookupRange', 'resultRange', 'fallback'], description: { en: 'Searches a range in any direction and returns a matching value.', de: 'Durchsucht einen Bereich in jede Richtung und liefert einen passenden Wert.' }, example: 'XLOOKUP("Service",A3:A30,B3:B30)' },
  { name: 'VLOOKUP', category: 'lookup', args: ['searchKey', 'range', 'column', 'isApproximate'], description: { en: 'Searches the first column and returns a value from another column of the row.', de: 'Sucht in der ersten Spalte und liefert einen Wert aus einer anderen Spalte der Zeile.' }, example: 'VLOOKUP("Service",A3:C30,3,FALSE())' },
  { name: 'HLOOKUP', category: 'lookup', args: ['searchKey', 'range', 'row', 'isApproximate'], description: { en: 'Searches the first row and returns a value from another row of the column.', de: 'Sucht in der ersten Zeile und liefert einen Wert aus einer anderen Zeile der Spalte.' }, example: 'HLOOKUP("Q2",A1:E10,3,FALSE())' },
  { name: 'INDEX', category: 'lookup', args: ['range', 'row', 'column'], description: { en: 'The value at a position in a range.', de: 'Der Wert an einer Position in einem Bereich.' }, example: 'INDEX(A3:C30,2,3)' },
  { name: 'MATCH', category: 'lookup', args: ['searchKey', 'range', 'matchType'], description: { en: 'The position of a value in a range.', de: 'Die Position eines Werts in einem Bereich.' }, example: 'MATCH("Service",A3:A30,0)' },
  { name: 'CHOOSE', category: 'lookup', args: ['index', 'value1', 'value2'], description: { en: 'Selects a value from a list by its 1-based index.', de: 'Wählt einen Wert anhand seiner Position aus einer Liste.' }, example: 'CHOOSE(2,"Q1","Q2","Q3","Q4")' },
  { name: 'FILTER', category: 'lookup', args: ['range', 'include'], description: { en: 'Filters a 1D range by matching boolean conditions.', de: 'Filtert einen eindimensionalen Bereich anhand von Bedingungen.' }, example: 'FILTER(B3:B10,B3:B10>100)' },
  { name: 'UNIQUE', category: 'lookup', args: ['range'], description: { en: 'Returns distinct values from a range.', de: 'Liefert die eindeutigen Werte ohne Duplikate.' }, example: 'UNIQUE(B3:B10)' },
  { name: 'SORT', category: 'lookup', args: ['range', 'sortIndex', 'sortOrder', 'byCol'], description: { en: 'Sorts a range dynamically.', de: 'Sortiert einen Bereich dynamisch als Matrixformel.' }, example: 'SORT(B3:B7)' },
  { name: 'SEQUENCE', category: 'lookup', args: ['rows', 'cols', 'start', 'step'], description: { en: 'Generates a sequence of numbers.', de: 'Erzeugt eine fortlaufende Zahlenfolge.' }, example: 'SEQUENCE(5,1,1,1)' },
  { name: 'MMULT', category: 'lookup', args: ['array1', 'array2'], description: { en: 'Matrix product of two arrays.', de: 'Matrizenprodukt zweier Matrizen.' }, example: 'MMULT({1,2;3,4},{5;6})' },
  { name: 'TRANSPOSE', category: 'lookup', args: ['array'], description: { en: 'Turns rows into columns and columns into rows.', de: 'Dreht Zeilen in Spalten und Spalten in Zeilen (Transponieren).' }, example: 'TRANSPOSE(B3:D3)' },
  { name: 'OFFSET', category: 'lookup', args: ['reference', 'rows', 'cols', 'height', 'width'], description: { en: 'Returns a reference shifted by rows and columns.', de: 'Liefert einen um Zeilen und Spalten verschobenen Bezug.' }, example: 'OFFSET(A1,2,1)' },
  { name: 'ROWS', category: 'lookup', args: ['range'], description: { en: 'Number of rows in a reference.', de: 'Anzahl der Zeilen eines Bezugs.' }, example: 'ROWS(B3:B10)' },
  { name: 'COLUMNS', category: 'lookup', args: ['range'], description: { en: 'Number of columns in a reference.', de: 'Anzahl der Spalten eines Bezugs.' }, example: 'COLUMNS(A1:E1)' },
  { name: 'ADDRESS', category: 'lookup', args: ['row', 'column', 'absNum'], description: { en: 'Creates a cell address string from row and column.', de: 'Erzeugt eine Zelladresse als Text aus Zeile und Spalte.' }, example: 'ADDRESS(3,2)' },

  // ------------------------------------------------------------------- info
  { name: 'ISBLANK', category: 'info', args: ['value'], description: { en: 'TRUE when a cell is empty.', de: 'WAHR, wenn eine Zelle leer ist.' }, example: 'ISBLANK(A3)' },
  { name: 'ISNUMBER', category: 'info', args: ['value'], description: { en: 'TRUE when a value is a number.', de: 'WAHR, wenn ein Wert eine Zahl ist.' }, example: 'ISNUMBER(B3)' },
  { name: 'ISTEXT', category: 'info', args: ['value'], description: { en: 'TRUE when a value is text.', de: 'WAHR, wenn ein Wert Text ist.' }, example: 'ISTEXT(A3)' },
  { name: 'ISERROR', category: 'info', args: ['value'], description: { en: 'TRUE when a value is an error.', de: 'WAHR, wenn ein Wert ein Fehler ist.' }, example: 'ISERROR(B3/C3)' },
  { name: 'ISNA', category: 'info', args: ['value'], description: { en: 'TRUE when a value is the #N/A error.', de: 'WAHR, wenn ein Wert der Fehler #NV (#N/A) ist.' }, example: 'ISNA(B3)' },
  { name: 'ISFORMULA', category: 'info', args: ['reference'], description: { en: 'TRUE when the referenced cell contains a formula.', de: 'WAHR, wenn die referenzierte Zelle eine Formel enthält.' }, example: 'ISFORMULA(A1)' },
  { name: 'ISLOGICAL', category: 'info', args: ['value'], description: { en: 'TRUE when a value is a boolean.', de: 'WAHR, wenn ein Wert ein Wahrheitswert ist.' }, example: 'ISLOGICAL(TRUE())' },
  { name: 'ISEVEN', category: 'info', args: ['number'], description: { en: 'TRUE if the number is even.', de: 'WAHR, wenn die Zahl gerade ist.' }, example: 'ISEVEN(4)' },
  { name: 'ISODD', category: 'info', args: ['number'], description: { en: 'TRUE if the number is odd.', de: 'WAHR, wenn die Zahl ungerade ist.' }, example: 'ISODD(5)' },
  { name: 'FORMULATEXT', category: 'info', args: ['reference'], description: { en: 'Returns the formula stored in a cell as text.', de: 'Gibt die Formel einer Zelle als Text zurück.' }, example: 'FORMULATEXT(A40)' },
  { name: 'ROW', category: 'info', args: ['reference'], description: { en: 'The row number of a reference.', de: 'Die Zeilennummer eines Verweises.' }, example: 'ROW(B3)' },
  { name: 'COLUMN', category: 'info', args: ['reference'], description: { en: 'The column number of a reference.', de: 'Die Spaltennummer eines Verweises.' }, example: 'COLUMN(B3)' },
  { name: 'SHEET', category: 'info', args: ['value'], description: { en: 'Returns the 1-based sheet index.', de: 'Liefert die 1-basierte Nummer des Tabellenblatts.' }, example: 'SHEET()' },
  { name: 'SHEETS', category: 'info', args: ['reference'], description: { en: 'Returns the total number of sheets in the workbook.', de: 'Liefert die Gesamtanzahl der Blätter in der Mappe.' }, example: 'SHEETS()' },
  { name: 'N', category: 'info', args: ['value'], description: { en: 'Converts a value to a number.', de: 'Wandelt einen Wert in eine Zahl um.' }, example: 'N(TRUE())' },
];
