"""Settings in one place."""
LT_OFFSET_HOURS = 5   # Pakistan local time (LT) = UTC + 5, fixed
NATIVE_ZONE = {"ned": "LT", "didd": "UTC", "lama": "UTC", "gfgm": "UTC", "overhauser": "UTC"}   # time zone each instrument writes its files in
INSTRUMENT_NAMES = {"ned": "Xianhuashun", "didd": "dIdD", "lama": "LAMA", "gfgm": "GFGM", "overhauser": "Overhauser"}   # names shown to users ("ned" = Xianhuashun magnetometer)
MONTHS = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
MAX_DATASETS = 4                                   # datasets kept in memory
MAX_UPLOAD_BYTES = 4 * 1024**3

STATIONS = {"SON": "Sonmiani", "ISB": "Islamabad", "KHI": "Karachi", "PEW": "Peshawar", "OTH": "Other (for future)"}   # add new stations here (code: name)
# Default windows (tested on real data, Dec 2026): long enough for 3-8 sample spike bursts and safe for most pulsations,
# short enough to follow the field. LAMA is 1-minute data, so it needs a window of many minutes.
DEFAULT_OUTLIER_WINDOW_S = {"ned": 60, "didd": 120, "lama": 1200, "gfgm": 60, "overhauser": 60}
DEFAULT_SMOOTH_WINDOW_S = {"ned": 11, "didd": 15, "lama": 180, "gfgm": 11, "overhauser": 11}     # median ~11 s kept 60 s waves at 99 %
MAX_DAYS = {"ned": 7, "didd": 7, "lama": 7, "gfgm": 1, "overhauser": 7}   # most days one plot may show, per instrument (60 Hz GFGM data is very large)
# ---------------- CDF (INTERMAGNET ImagCDF 1.3 layout + NASA ISTP attributes) ----------------
STATION_INFO = {"SON": {"name": "Sonmiani", "lat": 25.1949, "lon": 64.7479, "elev": 3.0}}   # geodetic deg N, deg E, metres
INSTITUTION = "SUPARCO"
CENTRE = "PSWC>Pakistan Space Weather Centre"
PI_NAME = "Madeeha Talha"
CDF_CADENCE_S = {"ned": 1, "didd": 5, "lama": 60, "gfgm": 1, "overhauser": 1}            # samples per file (GFGM 60 Hz is averaged to 1 s)
# portal column -> ImagCDF element code. dIdD F is measured by its own sensor, so it is the independent scalar S.
CDF_ELEMENTS = {"ned": {"X": "X", "Y": "Y", "Z": "Z", "F": "F"},
                "didd": {"X": "X", "Y": "Y", "Z": "Z", "F": "S", "Dec": "D", "Inc": "I"},
                "lama": {"H": "H", "D": "D", "Z": "Z", "F": "F"},
                "gfgm": {"X": "X", "Y": "Y", "Z": "Z"},
                "overhauser": {"F": "S"}}                     # Overhauser: measured total field only (scalar S)
CDF_ELEMENTS_RECORDED = {"ned": "XYZF", "didd": "XYZS", "lama": "HDZF", "gfgm": "XYZ", "overhauser": "S"}   # dIdD D and I are extra variables
CDF_TEMPERATURE = {"gfgm": "Temp"}                                   # column written as Temperature1
TERMS_OF_USE = ("Data provided by the Pakistan Space Weather Centre (PSWC), SUPARCO. These data are made available for "
                "scientific research and educational purposes. Users must acknowledge PSWC/SUPARCO and the observatory in any "
                "publication or presentation that uses these data, and should contact the Principal Investigator (Madeeha Talha) "
                "before using them for commercial or operational services. Data are provided as-is; Level 1 data are unverified "
                "raw measurements and Level 2 data have been edited (outliers removed and/or smoothed) and may change in later releases.")
ACKNOWLEDGEMENT = "We acknowledge the Pakistan Space Weather Centre (PSWC), SUPARCO, for providing the magnetometer data."

UNITS = {"X": "nT", "Y": "nT", "Z": "nT", "F": "nT", "H": "nT",   # unit of each column after reading
         "D": "arcmin",                                         # LAMA declination
         "Inc": "deg", "Dec": "deg",                            # dIdD inclination / declination
         "Temp": "°C",                                          # GFGM sensor temperature
         "Quality": ""}                                         # Overhauser signal quality (99 = best)
AUX_COLUMNS = ["Temp", "Quality"]                              # support columns: not cleaned by default
OVERHAUSER_MIN_QUALITY = 50   # below this the Overhauser reading is unreliable (Oct 2022 test), so F is set missing


