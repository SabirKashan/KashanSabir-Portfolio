-- Running happens in every town, not only in five cities.

-- Places --------------------------------------------------------------------------------------

-- The board on Home shows only the featured cities. Everyone can search for the others.
alter table public.cities add column featured boolean not null default false;
update public.cities set featured = true where slug in ('islamabad', 'rawalpindi', 'lahore', 'karachi', 'nathia-gali');

-- Name, name in Urdu, latitude, longitude. From GeoNames (geonames.org, CC BY 4.0), with corrections.
-- The address of a place comes from its name: "Dera Ghazi Khan" becomes "dera-ghazi-khan".
insert into public.cities (slug, name, name_ur, lat, lng)
select trim(both '-' from regexp_replace(lower(split_part(line, '|', 1)), '[^a-z0-9]+', '-', 'g')),
  split_part(line, '|', 1), split_part(line, '|', 2),
  split_part(line, '|', 3)::double precision, split_part(line, '|', 4)::double precision
from regexp_split_to_table($places$Abbottabad|ایبٹ آباد|34.15|73.21
Adilpur|عادل پور|27.94|69.32
Ahmadpur East|احمد پور شرقیہ|29.14|71.26
Ahmadpur Sial|احمد پور سیال|30.68|71.74
Akora Khattak|اکوڑہ خٹک|34|72.13
Alahabad|الہ آباد|30.88|74.06
Aliabad|علی آباد|36.31|74.62
Alipur|علی پور|29.38|70.91
Alizai|علیزئی|33.54|70.35
Alpurai|الپوری|34.92|72.63
Aman Garh|امان گڑھ|34.01|71.93
Arifwala|عارف والا|30.29|73.07
Astore|استور|35.35|74.86
Athmuqam|اٹھ مقام|34.57|73.9
Attock|اٹک|33.77|72.36
Awaran|آواران|26.46|65.23
Badah|باڈہ|27.34|68.03
Baddomalhi|بدو ملہی|31.99|74.66
Badin|بدین|24.66|68.84
Baffa|بفہ|34.44|73.22
Bagarji|باگڑجی|27.75|68.76
Bagh|باغ|33.98|73.78
Bahawalnagar|بہاولنگر|30.55|73.39
Bahawalpur|بہاولپور|29.4|71.68
Bahrain (Swat)|بحرین (سوات)|35.21|72.55
Balakot|بالاکوٹ|34.55|73.35
Bandhi|باندھی|26.59|68.3
Bannu|بنوں|32.99|70.6
Barkhan|بارخان|29.9|69.53
Basirpur|بصیر پور|30.58|73.84
Batkhela|بٹ خیلہ|34.62|71.97
Battagram|بٹگرام|34.68|73.02
Begowala|بیگووالہ|32.44|74.27
Bela|بیلہ|26.23|66.31
Berani|بیرانی|25.78|68.81
Bhag|بھاگ|29.04|67.82
Bhakkar|بھکر|31.63|71.06
Bhalwal|بھلوال|32.27|72.9
Bhan|بھان|26.56|67.72
Bhaun|بھون|32.86|72.76
Bhawana|بھوانہ|31.57|72.65
Bhera|بھیرہ|32.48|72.91
Bhimbar|بھمبر|32.97|74.08
Bhiria|بھریا|26.91|68.19
Bhit Shah|بھٹ شاہ|25.81|68.49
Bhopalwala|بھوپال والا|32.43|74.36
Buni|بونی|36.27|72.26
Burewala|بورے والا|30.17|72.65
Chak Jhumra|چک جھمرہ|31.57|73.18
Chakdara|چکدرہ|34.65|72.03
Chaksawari|چکسواری|33.26|73.79
Chakwal|چکوال|32.93|72.85
Chaman|چمن|30.92|66.45
Chamber|چمبڑ|25.29|68.81
Charhoi|چڑھوئی|33.3|73.95
Charsadda|چارسدہ|34.15|71.74
Chawinda|چونڈہ|32.34|74.71
Chenab Nagar|چناب نگر|31.76|72.91
Chhor|چھور|25.51|69.78
Chichawatni|چیچہ وطنی|30.53|72.69
Chilas|چلاس|35.41|74.1
Chiniot|چنیوٹ|31.72|72.98
Chishtian|چشتیاں|29.8|72.86
Chitral|چترال|35.85|71.79
Choa Saidan Shah|چوآ سیدن شاہ|32.72|72.99
Chuhar Jamali|چوہڑ جمالی|24.39|67.99
Chunian|چونیاں|30.97|73.98
Dadhar|دھادر|29.47|67.65
Dadu|دادو|26.73|67.78
Daggar|ڈگر|34.51|72.48
Daharki|ڈھرکی|28.05|69.7
Daira Din Panah|دائرہ دین پناہ|30.57|70.94
Dajal|داجل|29.56|70.38
Dalbandin|دالبندین|28.89|64.41
Dambudas|ڈمبوداس|35.6|75.22
Darya Khan|دریا خان|31.78|71.1
Dasu|داسو|35.29|73.29
Datta Khel|دتہ خیل|32.91|69.74
Daud Khel|داؤد خیل|32.88|71.57
Daulatpur|دولت پور|26.5|67.97
Daultala|دولتالہ|33.19|73.14
Daur|دوڑ|26.46|68.32
Dera Allahyar|ڈیرہ اللہ یار|28.37|68.35
Dera Bugti|ڈیرہ بگٹی|29.04|69.16
Dera Ghazi Khan|ڈیرہ غازی خان|30.05|70.64
Dera Ismail Khan|ڈیرہ اسماعیل خان|31.83|70.9
Dera Murad Jamali|ڈیرہ مراد جمالی|28.55|68.22
Dhaunkal|دھونکل|32.41|74.14
Dhirkot|دھیرکوٹ|34.04|73.58
Dhoro Naro|ڈھورو نارو|25.5|69.57
Digri|ڈگری|25.16|69.11
Dijkot|ڈجکوٹ|31.22|73
Dina|دینہ|33.03|73.6
Dinga|ڈنگہ|32.64|73.72
Dipalpur|دیپالپور|30.67|73.65
Diplo|ڈیپلو|24.47|69.58
Doaba|دوآبہ|33.42|70.74
Dokri|ڈوکری|27.37|68.1
Duki|دکی|30.15|68.57
Dullewala|دلےوالا|31.83|71.44
Dunga Bunga|ڈونگا بونگا|29.75|73.24
Dunyapur|دنیا پور|29.8|71.74
Eminabad|ایمن آباد|32.04|74.26
Faisalabad|فیصل آباد|31.42|73.09
Faqirwali|فقیروالی|29.47|73.03
Farooqabad|فاروق آباد|31.75|73.8
Faruka|فروکہ|31.89|72.41
Fateh Jang|فتح جنگ|33.56|72.64
Fatehpur|فتح پور|31.18|71.22
Fazilpur|فاضل پور|29.3|70.45
Fort Abbas|فورٹ عباس|29.19|72.86
Gadani|گڈانی|25.12|66.73
Gakuch|گاہکوچ|36.18|73.76
Gambat|گمبٹ|27.35|68.52
Gandakha|گنداخہ|28.01|67.85
Gandava|گنداواہ|28.61|67.49
Garelo|گاریلو|27.44|68.08
Garh Maharaja|گڑھ مہاراجہ|30.83|71.9
Garhi Dupatta|گڑھی دوپٹہ|34.23|73.62
Garhi Khairo|گڑھی خیرو|28.06|67.98
Garhi Yasin|گڑھی یاسین|27.91|68.51
Gharo|گھارو|24.74|67.59
Ghauspur|غوث پور|28.14|69.08
Ghotki|گھوٹکی|28|69.32
Gilgit|گلگت|35.92|74.31
Gojra|گوجرہ|31.15|72.68
Gujar Khan|گوجرخان|33.25|73.3
Gujranwala|گوجرانوالہ|32.16|74.19
Gujrat|گجرات|32.57|74.08
Gwadar|گوادر|25.12|62.33
Hadali|ہڈالی|32.3|72.19
Hafizabad|حافظ آباد|32.07|73.69
Hajira|ہجیرہ|33.77|73.89
Hala|ہالا|25.81|68.42
Hangu|ہنگو|33.53|71.06
Harappa|ہڑپہ|30.63|72.87
Haripur|ہری پور|34|72.93
Harnai|ہرنائی|30.1|67.94
Harnoli|ہرنولی|32.28|71.55
Haroonabad|ہارون آباد|29.61|73.14
Hasan Abdal|حسن ابدال|33.82|72.69
Hasilpur|حاصل پور|29.69|72.55
Hattian Bala|ہٹیاں بالا|34.17|73.74
Haveli Lakha|حویلی لکھا|30.45|73.69
Havelian|حویلیاں|34.05|73.16
Hazro|حضرو|33.91|72.49
Hingorja|ہنگورجہ|27.21|68.42
Hub|حب|25.03|66.89
Hujra Shah Muqim|حجرہ شاہ مقیم|30.74|73.82
Hunza (Karimabad)|ہنزہ (کریم آباد)|36.33|74.66
Hyderabad|حیدرآباد|25.39|68.37
Islamgarh|اسلام گڑھ|33.19|73.84
Islamkot|اسلام کوٹ|24.7|70.18
Jacobabad|جیکب آباد|28.28|68.44
Jaglot|جگلوٹ|35.69|74.62
Jahangira|جہانگیرا|33.96|72.22
Jahanian|جہانیاں|30.04|71.82
Jahanian Shah|جہانیاں شاہ|31.81|72.28
Jalalpur Jattan|جلالپور جٹاں|32.64|74.21
Jalalpur Pirwala|جلالپور پیروالا|29.51|71.22
Jam Sahib|جام صاحب|26.3|68.63
Jampur|جام پور|29.64|70.6
Jamrud|جمرود|34|71.38
Jamshoro|جام شورو|25.44|68.28
Jand|جنڈ|33.43|72.02
Jandiala Sher Khan|جنڈیالہ شیر خان|31.82|73.92
Jaranwala|جڑانوالہ|31.33|73.42
Jati|جاتی|24.35|68.27
Jatoi|جتوئی|29.52|70.84
Jauharabad|جوہرآباد|32.29|72.28
Jhang|جھنگ|31.27|72.32
Jhawarian|جھاوریاں|32.36|72.62
Jhelum|جہلم|32.93|73.73
Jhol|جھول|25.96|68.89
Jiwani|جیوانی|25.05|61.75
Johi|جوہی|26.69|67.61
Kabal|کبل|34.79|72.28
Kabirwala|کبیر والا|30.4|71.86
Kahna Nau|کاہنہ نو|31.37|74.37
Kahror Pakka|کہروڑ پکا|29.62|71.91
Kahuta|کہوٹہ|33.59|73.39
Kalabagh|کالا باغ|32.96|71.55
Kalam|کالام|35.49|72.59
Kalaswala|کلاسوالہ|32.2|74.65
Kalat|قلات|29.03|66.59
Kaleke Mandi|کالیکی منڈی|31.98|73.6
Kallar Kahar|کلرکہار|32.78|72.7
Kallar Syedan|کلر سیداں|33.41|73.38
Kallur Kot|کلور کوٹ|32.16|71.27
Kamalia|کمالیہ|30.73|72.65
Kamar Mushani|کمر مشانی|32.84|71.36
Kamoke|کامونکے|31.98|74.22
Kamra|کامرہ|33.85|72.4
Kandhkot|کندھ کوٹ|28.25|69.18
Kandiaro|کنڈیارو|27.06|68.21
Kanganpur|کنگن پور|30.76|74.12
Karak|کرک|33.12|71.09
Karaundi|کرونڈی|26.9|68.41
Karor Lal Esan|کروڑ لعل عیسن|31.22|70.95
Kashmor|کشمور|28.43|69.58
Kasur|قصور|31.12|74.45
Keti Bandar|کیٹی بندر|24.14|67.45
Khadro|کھڈرو|26.15|68.72
Khai Gala|کھائیگلہ|33.85|73.83
Khairpur Mirs|خیرپور میرس|27.53|68.76
Khairpur Nathan Shah|خیرپور ناتھن شاہ|27.09|67.73
Khairpur Tamewali|خیرپور ٹامیوالی|29.58|72.24
Khalabat|کھلابٹ|34.06|72.89
Khanewal|خانیوال|30.3|71.93
Khangah Dogran|خانقاہ ڈوگراں|31.83|73.62
Khangarh|خان گڑھ|29.91|71.16
Khanpur|خان پور|28.65|70.66
Khanpur Mahar|خانپور مہر|27.84|69.41
Khaplu|خپلو|35.16|76.33
Khar|خار|34.74|71.53
Kharan|خاران|28.58|65.42
Kharian|کھاریاں|32.82|73.89
Khewra|کھیوڑہ|32.65|73.01
Khuiratta|کھوئی رٹہ|33.36|74.03
Khurrianwala|کھرڑیانوالہ|31.5|73.27
Khushab|خوشاب|32.3|72.35
Khuzdar|خضدار|27.81|66.61
Kohat|کوہاٹ|33.58|71.45
Kohlu|کوہلو|29.9|69.25
Kot Addu|کوٹ ادو|30.47|70.97
Kot Diji|کوٹ ڈیجی|27.34|68.71
Kot Ghulam Muhammad|کوٹ غلام محمد|25.29|69.25
Kot Momin|کوٹ مومن|32.19|73.03
Kot Radha Kishan|کوٹ رادھا کشن|31.17|74.1
Kot Samaba|کوٹ سمابہ|28.55|70.47
Kot Sultan|کوٹ سلطان|30.77|70.93
Kotli|کوٹلی|33.52|73.9
Kotli Loharan|کوٹلی لوہاراں|32.59|74.49
Kotri|کوٹری|25.37|68.31
Kulachi|کلاچی|31.93|70.46
Kundian|کندیاں|32.46|71.48
Kunjah|کنجاہ|32.53|73.97
Kunri|کنری|25.18|69.57
Lachi|لاچی|33.38|71.34
Lakhi|لکھی|27.85|68.7
Lakki Marwat|لکی مروت|32.61|70.91
Lala Musa|لالہ موسیٰ|32.7|73.96
Lalian|لالیاں|31.82|72.8
Landi Kotal|لنڈی کوتل|34.1|71.14
Larkana|لاڑکانہ|27.56|68.21
Lawa|لاوہ|32.7|71.93
Layyah|لیہ|30.96|70.94
Lodhran|لودہراں|29.53|71.63
Loralai|لورالائی|30.37|68.6
Mach|مچھ|29.86|67.33
Madeji|مدیجی|27.75|68.45
Mailsi|میلسی|29.8|72.17
Malakand|مالاکنڈ|34.57|71.93
Malakwal|ملکوال|32.55|73.21
Mamu Kanjan|ماموں کانجن|30.83|72.8
Mandi Bahauddin|منڈی بہاؤالدین|32.59|73.49
Mandra|مندرہ|33.36|73.24
Mangla|منگلا|33.13|73.64
Manhala|منہالہ|31.53|74.55
Manjhand|مانجھند|25.91|68.24
Mankera|منکیرہ|31.39|71.44
Mansehra|مانسہرہ|34.33|73.2
Mardan|مردان|34.2|72.05
Mastung|مستونگ|29.8|66.85
Matiari|مٹیاری|25.6|68.45
Matli|ماتلی|25.04|68.66
Mehar|میہڑ|27.18|67.82
Mehrabpur|محراب پور|27.11|68.42
Mian Channun|میاں چنوں|30.44|72.36
Mian Sahib|میاں صاحب|28.15|68.64
Mianwali|میانوالی|32.58|71.53
Minchinabad|منچن آباد|30.16|73.57
Mingora (Swat)|مینگورہ (سوات)|34.78|72.36
Miran Shah|میران شاہ|33|70.07
Miro Khan|میرو خان|27.76|68.09
Mirpur|میرپور|33.15|73.75
Mirpur Bathoro|میرپور بٹھورو|24.73|68.26
Mirpur Khas|میرپور خاص|25.53|69.01
Mirpur Mathelo|میرپور ماتھیلو|28.02|69.55
Mirpur Sakro|میرپور ساکرو|24.55|67.63
Mirwah Gorchani|میرواہ گورچانی|25.31|69.05
Mitha Tiwana|مٹھہ ٹوانہ|32.25|72.11
Mithi|مٹھی|24.74|69.8
Moro|مورو|26.66|68
Multan|ملتان|30.2|71.48
Muridke|مریدکے|31.8|74.26
Murree|مری|33.91|73.39
Musakhel|موسیٰ خیل|30.86|69.82
Mustafabad|مصطفیٰ آباد|30.89|73.5
Muzaffarabad|مظفر آباد|34.37|73.47
Muzaffargarh|مظفر گڑھ|30.07|71.19
Nabisar|نبی سر|25.07|69.64
Nagir|نگر|36.28|74.72
Nankana Sahib|ننکانہ صاحب|31.45|73.71
Naran|ناران|34.91|73.65
Narang Mandi|نارنگ منڈی|31.9|74.52
Narowal|نارووال|32.1|74.87
Nasirabad|نصیر آباد|27.38|67.92
Naudero|نوڈیرو|27.67|68.36
Naukot|نوکوٹ|24.86|69.4
Naushahro Feroze|نوشہرو فیروز|26.84|68.12
Nawabshah|نوابشاہ|26.24|68.4
Nok Kundi|نوک کنڈی|28.83|62.75
Nowshera|نوشہرہ|34.02|71.98
Nowshera Virkan|نوشہرہ ورکاں|31.96|73.97
Nushki|نوشکی|29.55|66.02
Oghi|اوگی|34.5|73.01
Okara|اوکاڑہ|30.81|73.45
Ormara|اورماڑہ|25.21|64.64
Pabbi|پبی|34.01|71.79
Pad Idan|پڈیدن|26.77|68.3
Paharpur|پہاڑ پور|32.11|70.97
Pakpattan|پاکپتن|30.34|73.39
Pallandri|پلندری|33.72|73.68
Panjgur|پنجگور|26.97|64.09
Pano Aqil|پنوعاقل|27.86|69.11
Parachinar|پاراچنار|33.9|70.1
Pasni|پسنی|25.26|63.47
Pasrur|پسرور|32.26|74.66
Patan|پٹن|35.11|73.01
Pattoki|پتوکی|31.02|73.85
Peshawar|پشاور|34.01|71.58
Phalia|پھالیہ|32.43|73.58
Phool Nagar|پھول نگر|31.2|73.95
Phulra|پھلڑہ|34.34|73.06
Pind Dadan Khan|پنڈ دادن خان|32.59|73.04
Pindi Bhattian|پنڈی بھٹیاں|31.9|73.27
Pindi Gheb|پنڈی گھیب|33.24|72.26
Pir Jo Goth|پیر جو گوٹھ|27.59|68.62
Pir Mahal|پیرمحل|30.77|72.43
Pishin|پشین|30.58|66.99
Pithoro|پتھورو|25.51|69.38
Qabula|قبولہ|30.18|73.07
Qadirpur Ran|قادر پور راں|30.29|71.67
Qambar|قمبر|27.59|68
Qila Abdullah|قلعہ عبد اللہ|30.73|66.66
Qila Saifullah|قلعہ سیف اللہ|30.7|68.36
Quetta|کوئٹہ|30.18|67
Rahim Yar Khan|رحیم یار خان|28.42|70.3
Raiwind|رائے ونڈ|31.25|74.22
Raja Jang|راجہ جنگ|31.22|74.25
Rajanpur|راجن پور|29.1|70.33
Ranipur|رانی پور|27.29|68.51
Rasulnagar|رسول نگر|32.33|73.78
Ratodero|رتوڈیرو|27.8|68.29
Rawalakot|راولاکوٹ|33.86|73.76
Renala Khurd|رینالہ خورد|30.88|73.6
Risalpur|رسالپور|34.06|71.99
Rohri|روہڑی|27.69|68.9
Rojhan|روجھان|28.69|69.95
Rustam|رستم|27.97|68.8
Sadiqabad|صادق آباد|28.31|70.13
Sahiwal|ساہیوال|30.67|73.1
Saidu Sharif|سیدو شریف|34.75|72.36
Sakrand|سکرنڈ|26.14|68.27
Samaro|سامارو|25.28|69.4
Sambrial|سمبڑیال|32.48|74.35
Sanghar|سانگھڑ|26.05|68.95
Sangla Hill|سانگلہ ہل|31.72|73.38
Sanjwal|سنجوال|33.76|72.43
Sann|سن|26.04|68.14
Sarai Alamgir|سرائے عالمگیر|32.9|73.76
Sarai Naurang|سرائے نورنگ|32.83|70.78
Sarai Sidhu|سرائے سدھو|30.59|71.97
Sargodha|سرگودھا|32.09|72.67
Sehnsa|سہنسہ|33.51|73.75
Sehwan|سیہون|26.42|67.86
Shabqadar|شب قدر|34.22|71.55
Shahdadkot|شہداد کوٹ|27.85|67.91
Shahdadpur|شہدادپور|25.93|68.62
Shahkot|شاہکوٹ|31.57|73.49
Shahpur|شاہ پور|32.27|72.47
Shahpur Chakar|شاہ پور چاکر|26.15|68.65
Shakargarh|شکر گڑھ|32.26|75.16
Sharqpur Sharif|شرقپور شریف|31.46|74.1
Shehr Sultan|شہر سلطان|29.58|71.02
Sheikhupura|شیخوپورہ|31.71|73.99
Shigar|شگر|35.42|75.74
Shikarpur|شکارپور|27.96|68.64
Shorkot|شورکوٹ|30.84|72.07
Shujaabad|شجاع آباد|29.88|71.29
Sialkot|سیالکوٹ|32.49|74.53
Sibi|سبی|29.54|67.88
Sillanwali|سلانوالی|31.83|72.54
Sinjhoro|سنجھورو|26.03|68.81
Skardu|سکردو|35.3|75.63
Sobhodero|صوبھو دیرو|27.3|68.4
Sohawa|سوہاوہ|33.12|73.42
Sohbatpur|صحبت پور|28.52|68.54
Sohdra|سوہدرہ|32.46|74.18
Sost|سوست|36.69|74.82
Sukheke Mandi|سکھکےکی منڈی|31.87|73.51
Sukkur|سکھر|27.7|68.86
Surab|سوراب|28.49|66.26
Swabi|صوابی|34.12|72.47
Taftan|تفتان|28.95|61.59
Talagang|تلہ گنگ|32.93|72.42
Talhar|تلہار|24.88|68.81
Tandlianwala|تاندلیانوالہ|31.03|73.13
Tando Adam|ٹنڈو آدم|25.77|68.66
Tando Allahyar|ٹنڈو الہ یار|25.46|68.72
Tando Bago|ٹنڈو باگو|24.79|68.97
Tando Jam|ٹنڈو جام|25.43|68.53
Tando Muhammad Khan|ٹنڈو محمد خان|25.12|68.54
Tangi|تنگی|34.3|71.65
Tangwani|تنگوانی|28.28|69
Tank|ٹانک|32.22|70.38
Taunsa|تونسہ|30.7|70.65
Taxila|ٹیکسلا|33.74|72.8
Thal (Kumrat)|تھل (کمراٹ)|35.48|72.24
Tharu Shah|تھارو شاہ|26.94|68.12
Thatta|ٹھٹہ|24.75|67.92
Thul|ٹھل|28.24|68.78
Timargara|تیمرگرہ|34.83|71.84
Toba Tek Singh|ٹوبہ ٹیک سنگھ|30.97|72.48
Tolti|طولتی|35.03|76.09
Topi|ٹوپی|34.07|72.62
Tordher|تورڈھیری|33.99|72.29
Tulamba|تلمبہ|30.53|72.24
Turbat|تربت|26|63.05
Ubauro|اباؤرو|28.16|69.73
Umarkot|عمرکوٹ|25.36|69.74
Upper Dir|دیر بالا|35.21|71.88
Usta Muhammad|اوستہ محمد|28.18|68.04
Uthal|اوتھل|25.81|66.62
Utmanzai|اتمانزئی|34.19|71.76
Vehari|وہاڑی|30.04|72.36
Wah Cantt|واہ کینٹ|33.77|72.75
Wana|وانا|32.3|69.57
Warah|وارہ|27.45|67.8
Washuk|واشک|27.73|64.81
Wazirabad|وزیر آباد|32.44|74.12
Yazman|یزمان|29.12|71.74
Zafarwal|ظفروال|32.34|74.9
Zahir Pir|ظاہر پیر|28.81|70.52
Zaida|زیدہ|34.06|72.47
Zhob|ژوب|31.34|69.45
Ziarat|زیارت|30.38|67.73$places$, '\n') as line
on conflict (slug) do nothing;

-- A club in a village ---------------------------------------------------------------------------

-- A village that is not on the list. The city is then the nearest town.
alter table public.clubs
  add column village text check (char_length(village) between 1 and 60),
  add constraint clubs_village_no_contact check (not private.has_contact_details(village));

create or replace function public.register_club(p_club jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_slug text;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  -- Two taps at the same time still count as two.
  perform 1 from public.profiles where user_id = auth.uid() for update;
  if (
    select count(*) from public.clubs c join public.club_leaders l on l.club_id = c.id
    where l.user_id = auth.uid() and c.status <> 'approved'
  ) >= 3 then
    raise exception 'too_many_clubs';
  end if;

  insert into public.clubs (slug, name, city_id, about, website, instagram, strava_club, women_only, village, status)
  select n.slug, n.name, n.city_id, n.about, n.website, n.instagram, n.strava_club, coalesce(n.women_only, false), n.village, 'pending'
  from jsonb_populate_record(null::public.clubs, p_club) n
  returning id, slug into v_id, v_slug;
  insert into public.club_leaders (club_id, user_id) values (v_id, auth.uid());
  return v_slug;
end;
$$;

create or replace function public.save_my_club(p_club_id uuid, p_club jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.leads_club(p_club_id) then
    raise exception 'leaders_only' using errcode = 'insufficient_privilege';
  end if;
  update public.clubs c
  set about = n.about, website = n.website, instagram = n.instagram, strava_club = n.strava_club,
      city_id = n.city_id, women_only = coalesce(n.women_only, false), village = n.village,
      name = case when c.status = 'approved' then c.name else coalesce(n.name, c.name) end,
      -- Someone who corrects a rejected club asks again.
      status = case when c.status = 'rejected' then 'pending' else c.status end
  from jsonb_populate_record(null::public.clubs, p_club) n
  where c.id = p_club_id;
end;
$$;

-- Races that people tell us about -----------------------------------------------------------------

create table public.race_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  city_id uuid not null references public.cities (id),
  village text check (char_length(village) between 1 and 60),
  race_date date,
  link text check (link ~* '^https?://' and char_length(link) <= 500),
  about text check (char_length(about) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint race_suggestions_no_contact check (
    not private.has_contact_details(name) and not private.has_contact_details(village)
    and not private.has_contact_details(link) and not private.has_contact_details(about)
  )
);
create index race_suggestions_user_id_idx on public.race_suggestions (user_id);
create index race_suggestions_city_id_idx on public.race_suggestions (city_id);
alter table public.race_suggestions enable row level security;

create function private.limit_race_suggestions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Two taps at the same time still count as two.
  perform 1 from public.profiles where user_id = new.user_id for update;
  if (select count(*) from public.race_suggestions where user_id = new.user_id and status = 'pending') >= 5 then
    raise exception 'too_many_races';
  end if;
  return new;
end;
$$;
create trigger limit_race_suggestions
before insert on public.race_suggestions
for each row execute function private.limit_race_suggestions();

revoke all on public.race_suggestions from anon, authenticated;
grant select on public.race_suggestions to authenticated;
grant insert (user_id, name, city_id, village, race_date, link, about) on public.race_suggestions to authenticated;
grant update (status) on public.race_suggestions to authenticated;

create policy "Read your own suggestions" on public.race_suggestions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Suggest a race" on public.race_suggestions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Admin decides on suggestions" on public.race_suggestions for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- "Download my data" has these too.
create or replace function public.get_my_data()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.my_first_data() || jsonb_build_object(
    'club_memberships', (
      select coalesce(jsonb_agg(jsonb_build_object('club', c.name, 'status', m.status, 'since', m.created_at)), '[]')
      from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid()
    ),
    'runs_you_came_to', (
      select coalesce(jsonb_agg(jsonb_build_object('run', w.title, 'starts_at', s.starts_at) order by s.starts_at), '[]')
      from public.attendances a
      join public.run_sessions s on s.id = a.session_id
      join public.weekly_runs w on w.id = s.weekly_run_id
      where a.user_id = auth.uid()
    ),
    'challenges', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'challenge', c.name, 'ticket', m.ticket, 'joined_at', m.created_at,
        'runs', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'day', r.run_day, 'km', r.km, 'seconds', r.seconds, 'status', r.status,
            'screenshot_stored', exists (select 1 from public.challenge_screenshots x where x.run_id = r.id)
          ) order by r.run_day), '[]')
          from public.challenge_runs r where r.challenge_id = m.challenge_id and r.user_id = m.user_id
        )
      )), '[]')
      from public.challenge_members m join public.challenges c on c.id = m.challenge_id where m.user_id = auth.uid()
    ),
    'league_teams', (
      select coalesce(jsonb_agg(jsonb_build_object('company', t.company, 'team', t.name)), '[]')
      from public.team_members m join public.teams t on t.id = m.team_id where m.user_id = auth.uid()
    ),
    'races_you_told_us_about', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'race', s.name, 'date', s.race_date, 'link', s.link, 'about', s.about, 'status', s.status, 'sent_at', s.created_at
      ) order by s.created_at), '[]')
      from public.race_suggestions s where s.user_id = auth.uid()
    )
  );
$$;
