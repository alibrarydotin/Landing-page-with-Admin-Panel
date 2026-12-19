import {
  CateringFoodCategoryMeta,
  CateringFoodMenuCategory,
  CateringFoodMenuItem,
} from '../types/oms';

/**
 * 22 Official Wedding, Reception & Event Catering Menu Categories
 * Exact order requested for Complete Bhojan & Banquet Food Menu Studio.
 */
export const BHOJAN_STANDARD_CATEGORIES: CateringFoodCategoryMeta[] = [
  { id: 'welcome-drinks', order: 1, label: 'Welcome Drinks & Sharbat', shortLabel: 'Welcome Drinks', description: 'Chilled traditional sharbats, royal mocktails, coolers & hot reception drinks', defaultVeg: true },
  { id: 'soups-broths', order: 2, label: 'Soups & Broths', shortLabel: 'Soups & Broths', description: 'Hot starters served with breadsticks, croutons & aromatic garnishes', defaultVeg: true },
  { id: 'raita-sides', order: 3, label: 'Salads, Raita & Chutneys', shortLabel: 'Salads & Raita', description: 'Crisp garden salads, flavoured curds, papads, pickles & artisanal chutneys', defaultVeg: true },
  { id: 'chaat-street', order: 4, label: 'Chaat & Street Food', shortLabel: 'Chaat & Street', description: 'Live Indian bazaar chaat stalls, crunchy puris, tikkis & tangy street favourites', defaultVeg: true },
  { id: 'veg-starters', order: 5, label: 'Veg Indian Starters', shortLabel: 'Veg Starters', description: 'Tandoori tikkas, stuffed kebabs, crispy pakoras & cocktail finger bites', defaultVeg: true },
  { id: 'non-veg-starters', order: 6, label: 'Non-Veg Indian Starters', shortLabel: 'Non-Veg Starters', description: 'Charcoal tikkas, royal seekh kebabs, crispy seafood & banquet skewers', defaultVeg: false },
  { id: 'breads', order: 7, label: 'Indian Breads & Parathas', shortLabel: 'Breads & Roti', description: 'Clay-oven naan, tandoori rotis, stuffed parathas, kulchas & flaky pooris', defaultVeg: true },
  { id: 'rice-biryani', order: 8, label: 'Rice, Pulao & Biryani', shortLabel: 'Rice & Biryani', description: 'Aged basmati pulaos, saffron dum biryanis, tahiri & aromatic festive rice', defaultVeg: true },
  { id: 'dal-lentils', order: 9, label: 'Dal, Kadhi & Lentils', shortLabel: 'Dal & Kadhi', description: 'Slow-simmered dals, tadkas, festive kadhis, rajma & spiced legumes', defaultVeg: true },
  { id: 'north-veg-curries', order: 10, label: 'North Indian Veg Curries', shortLabel: 'North Veg Curries', description: 'Rich paneer gravies, royal koftas, kormas & seasonal sabzi banquets', defaultVeg: true },
  { id: 'north-non-veg-curries', order: 11, label: 'North Indian Non-Veg Curries', shortLabel: 'North Non-Veg', description: 'Classic butter chicken, mutton rogan josh, kormas & royal coastal gravies', defaultVeg: false },
  { id: 'south-indian', order: 12, label: 'South Indian Specialities', shortLabel: 'South Indian', description: 'Crisp dosas, fluffy idlis, sambar, appams, chettinad & coastal delicacies', defaultVeg: true },
  { id: 'east-northeast', order: 13, label: 'East & North-East Indian', shortLabel: 'East & NE Indian', description: 'Bengali, Bihari, Odia, Assamese & Himalayan banquet classics', defaultVeg: true },
  { id: 'west-central', order: 14, label: 'West & Central Indian', shortLabel: 'West & Central', description: 'Rajasthani, Gujarati, Maharashtrian, Goan & Malwa festive fare', defaultVeg: true },
  { id: 'indo-chinese', order: 15, label: 'Indo-Chinese & Asian', shortLabel: 'Indo-Chinese', description: 'Wok-tossed noodles, fried rice, manchurian, momos & Thai/Pan-Asian favourites', defaultVeg: true },
  { id: 'live-global', order: 16, label: 'Live Counters & Global Food', shortLabel: 'Live & Global', description: 'Wood-fired pizzas, gourmet pastas, Mexican bars, Lebanese wraps & sizzlers', defaultVeg: true },
  { id: 'breakfast-brunch', order: 17, label: 'Breakfast & Brunch', shortLabel: 'Breakfast & Brunch', description: 'Morning haldi, tilak & corporate brunch spreads with live hot griddles', defaultVeg: true },
  { id: 'milk-chhena-sweets', order: 18, label: 'Milk & Chhena Sweets', shortLabel: 'Milk & Chhena', description: 'Fresh khoya, rasmalai, rasgulla, sandesh, peda & syrupy Bengali classics', defaultVeg: true },
  { id: 'halwa-kheer', order: 19, label: 'Halwa, Kheer & Traditional Sweets', shortLabel: 'Halwa & Kheer', description: 'Slow-roasted desi ghee halwas, kesar kheers, rabdi & warm wedding puddings', defaultVeg: true },
  { id: 'dryfruit-regional', order: 20, label: 'Dry Fruits & Regional Sweets', shortLabel: 'Dry Fruit Sweets', description: 'Kaju katli, royal baklava-style bites, laddoos & heritage regional mithai', defaultVeg: true },
  { id: 'south-festival-sweets', order: 21, label: 'South & Festival Sweets', shortLabel: 'South & Festival', description: 'Mysore pak, payasams, modak, gujiya, ghevar & auspicious festival sweets', defaultVeg: true },
  { id: 'international-desserts', order: 22, label: 'International Desserts, Ice Cream & Bakery', shortLabel: 'Desserts & Bakery', description: 'Artisanal gelatos, pastries, chocolate fountains, tarts, waffles & global sweets', defaultVeg: true },
];

/** Maps older 9-category IDs seamlessly to the new 22-category structure */
export function normalizeLegacyFoodCategory(cat: string): CateringFoodMenuCategory {
  switch (cat) {
    case 'chaat-snacks':
      return 'chaat-street';
    case 'starters':
      return 'veg-starters';
    case 'main-course':
      return 'north-veg-curries';
    case 'dal-curries':
      return 'dal-lentils';
    case 'sweets-mithai':
      return 'milk-chhena-sweets';
    default:
      return cat;
  }
}

/** Compact tuple: [name, desc, extraPerGuest, isJainFriendly, isSignature, isVeg?] */
type DishTuple = [string, string, number, boolean, boolean, boolean?];

const RAW_BHOJAN_DATA: Record<string, DishTuple[]> = {
  // 1. Welcome Drinks & Sharbat (24)
  'welcome-drinks': [
    ['Fresh Nimbu Masala Shikanji', 'Chilled lemon, roasted jeera, black salt & mint cooler', 0, true, true],
    ['Kesar Badam Thandai', 'Royal Banarasi spiced milk with saffron, pistachio & fennel', 20, true, true],
    ['Shahi Rose Gulab Sharbat', 'Fragrant Kannauj rose petals, sabja seeds & chilled milk', 0, true, true],
    ['Aam Panna Mint Cooler', 'Smoky roasted raw mango with pudina & black salt', 0, true, false],
    ['Khus Khus Green Sharbat', 'Earthy vetiver root syrup topped with chilled soda & lime', 0, true, false],
    ['Kokum Jeera Fizz', 'Tangy Konkan kokum infusion with sparkling soda', 0, true, false],
    ['Fresh Watermelon Basil Mojito', 'Crushed tarbooz juice with lime wedges & fresh basil', 15, true, true],
    ['Blue Lagoon Citrus Mocktail', 'Curacao blue cooler with lemon-lime fizz & mint sprig', 15, true, true],
    ['Virgin Strawberry Mojito', 'Muddled berry puree, mint leaves & crisp soda splash', 15, true, false],
    ['Jamun Kala Khatta Shooter', 'Tangy seasonal jamun shot with chaat masala rim', 15, true, false],
    ['Pista Elaichi Badam Milk', 'Warm saffron-almond milk served in earthen kulhad', 20, true, true],
    ['Masala Chai (Kulhad Live)', 'Assam CTC milk tea brewed fresh with ginger & cardamom', 0, true, true],
    ['South Indian Filter Coffee', 'Brass davara-tumbler frothy chicory blend coffee', 15, true, false],
    ['Cold Coffee with Vanilla Foam', 'Creamy iced espresso topped with rich dairy froth', 20, true, true],
    ['Fresh Sugarcane Ginger Juice', 'Live pressed ganna juice with lime & pudina', 15, true, false],
    ['Kiwi Mint Sparkling Cooler', 'Sweet-tart crushed kiwi with fizzy club soda', 20, true, false],
    ['Green Apple Soda Cooler', 'Crisp Granny Smith syrup with crushed ice & lemon', 15, true, false],
    ['Mango Alphonso Lassi', 'Thick creamy yogurt lassi blended with sweet mango pulp', 15, true, true],
    ['Punjabi Sweet Malai Lassi', 'Hand-churned Amritsari lassi topped with fresh malai', 0, true, false],
    ['Spiced Chaas (Jeera Buttermilk)', 'Light refreshing salted buttermilk with roasted cumin', 0, true, false],
    ['Bel (Wood Apple) Sharbat', 'Traditional cooling summer fruit drink with mild jaggery', 0, true, false],
    ['Paan Shot Cooler', 'Chilled Banarasi meetha paan & gulkand creamy shot', 20, true, true],
    ['Iced Peach & Lemon Tea', 'Refreshing brewed black tea infused with ripe peach', 15, true, false],
    ['Tender Coconut Water Station', 'Fresh green nariyal served chilled with eco straw', 30, true, true],
  ],

  // 2. Soups & Broths (22)
  'soups-broths': [
    ['Cream of Tomato Soup', 'Velvety roasted tomato soup served with crispy croutons', 0, true, true],
    ['Tomato Dhaniya Shorba', 'Spiced desi tomato broth finished with fresh coriander', 0, true, true],
    ['Sweet Corn Veg Soup', 'Silky golden corn soup with crisp minced vegetables', 0, true, true],
    ['Hot & Sour Veg Soup', 'Tangy soy-pepper broth loaded with julienned veggies', 0, false, true],
    ['Manchow Veg Soup', 'Garlic-soy Indo-Chinese soup topped with fried noodles', 0, false, true],
    ['Cream of Mushroom Soup', 'Earthy button mushroom veloute with toasted herb bread', 15, false, false],
    ['Broccoli Almond Soup', 'Healthy green broccoli puree garnished with toasted flakes', 20, true, true],
    ['Lemon Coriander Clear Soup', 'Light citrusy broth with fresh veggies & cilantro', 0, true, false],
    ['Roasted Pumpkin & Ginger Soup', 'Smooth sweet kaddu soup finished with cream swirl', 15, true, false],
    ['Minestrone Italian Soup', 'Hearty tomato-herb soup with pasta, beans & parmesan', 15, true, false],
    ['Thai Tom Yum Veg Soup', 'Lemongrass, galangal & kaffir lime spiced hot broth', 20, false, false],
    ['Dal Palak Shorba', 'Nutritious yellow lentil & spinach spiced Indian broth', 0, true, false],
    ['Subz Badam Shorba', 'Royal Mughlai roasted almond & saffron vegetable broth', 20, true, false],
    ['Talumein Veg Noodle Soup', 'Comforting Asian clear soup with soft veg noodles', 10, false, false],
    ['French Onion Soup', 'Caramelized onion broth with toasted cheese crouton', 20, false, false],
    ['Spinach & Corn Cream Soup', 'Vibrant palak and sweet corn rich velvet soup', 10, true, false],
    ['Burnt Garlic Clear Soup', 'Fragrant toasted garlic broth with bok choy & carrots', 10, false, false],
    ['Sweet Corn Chicken Soup', 'Classic shredded chicken & sweet corn comforting soup', 25, false, true, false],
    ['Chicken Manchow Soup', 'Bold garlic-pepper chicken broth with crunchy noodles', 25, false, true, false],
    ['Chicken Hot & Sour Soup', 'Spicy tangy broth with tender chicken & mushrooms', 25, false, false, false],
    ['Murgh Yakhni Shorba', 'Slow-simmered Kashmiri saffron chicken aromatic broth', 35, false, true, false],
    ['Mutton Paya Shorba', 'Traditional slow-cooked spiced royal bone broth', 45, false, false, false],
  ],

  // 3. Salads, Raita & Chutneys (24)
  'raita-sides': [
    ['Classic Garden Green Salad', 'Cucumber, tomato, carrot, beetroot, radish & lemon wedges', 0, true, true],
    ['Kachumber Tangy Salad', 'Finely diced onion-tomato-cucumber with chaat masala', 0, false, true],
    ['Russian Cream Salad', 'Diced veggies, pineapple & potato tossed in sweet mayo', 10, true, true],
    ['Sprouted Moong Chaat Salad', 'Protein-rich sprouts with pomegranate & lime dressing', 0, true, false],
    ['Greek Feta Olive Salad', 'Cherry tomatoes, olives, cucumber, bell pepper & feta', 20, true, false],
    ['Classic Caesar Salad', 'Crisp romaine, parmesan shavings, croutons & creamy dip', 20, false, true],
    ['Pasta Italian Herb Salad', 'Chilled tricolor penne with olives, corn & herbs', 15, true, false],
    ['Roasted Beetroot & Feta Salad', 'Caramelized beet wedges with candied walnuts & mint', 20, true, false],
    ['Fresh Seasonal Fruit Chaat', 'Cut apple, papaya, pineapple, melon & pomegranate pearls', 15, true, true],
    ['Sirka Pearl Onion (Vinegar)', 'Pickled crisp baby onions soaked in spiced beetroot juice', 0, false, true],
    ['Boondi Masala Raita', 'Chilled whipped curd with crisp boondi & roasted cumin', 0, true, true],
    ['Pineapple Sweet Raita', 'Creamy mildly sweet dahi folded with juicy pineapple cubes', 10, true, true],
    ['Burhani Garlic Raita', 'Smooth yogurt infused with golden fried garlic & chilli', 0, false, false],
    ['Mix Vegetable Cucumber Raita', 'Fresh curd with grated cucumber, tomato & coriander', 0, true, false],
    ['Anardana Pomegranate Raita', 'Cooling sweet-tart dahi studded with ruby pomegranate', 15, true, true],
    ['Palak Mint Cooling Raita', 'Pureed spinach & fresh mint blended into silky curd', 0, true, false],
    ['Dahi Pakodi Raita', 'Soft miniature besan pakodis soaked in spiced dahi', 10, true, false],
    ['Mint Coriander Hari Chutney', 'Fresh stone-ground pudina, dhaniya & green chilli dip', 0, true, true],
    ['Sweet Tamarind Date Chutney', 'Silky imli-khajoor chutney tempered with saunf & ginger', 0, true, true],
    ['Lehsun Lal Mirch Chutney', 'Fiery Rajasthani roasted garlic & red chilli chutney', 0, false, false],
    ['Fresh Coconut Curry Leaf Chutney', 'South Indian style creamy white narial chutney', 0, true, false],
    ['Roasted Peanut Tomato Chutney', 'Nutty tangy Andhra-style roasted moongphali chutney', 0, true, false],
    ['Assorted Papad Basket', 'Roasted & fried moong, urad, masala & khichiya papads', 0, true, true],
    ['Traditional Pickle Trio', 'Homemade mango, stuffed red chilli & mixed vegetable achaar', 0, true, false],
  ],

  // 4. Chaat & Street Food (25)
  'chaat-street': [
    ['Banarasi Golgappa (5 Pani)', 'Crisp suji/atta puris with mint, hing, imli, jeera & garlic pani', 15, true, true],
    ['Shahi Aloo Tikki Chole', 'Ghee-crisped potato patties topped with chole, dahi & chutneys', 15, false, true],
    ['Old Delhi Dahi Bhalla', 'Melt-in-mouth lentil dumplings drenched in chilled sweet curd', 0, true, true],
    ['Raj Kachori Grand Bowl', 'Giant crispy shell stuffed with bhalla, sprouts, sev & curd', 20, true, true],
    ['Papdi Chaat Platter', 'Crisp flour wafers layered with aloo, dahi, imli & nylon sev', 0, true, true],
    ['Crispy Palak Patta Chaat', 'Flash-fried spinach leaves topped with tangy sweet chutneys', 20, true, true],
    ['Agra Bedmi Poori Chaat', 'Spiced crispy dal puris served with tangy aloo tamatar', 15, true, false],
    ['Mumbai Bhel Puri Counter', 'Puffed rice tossed live with veggies, sev & tangy chutneys', 0, true, false],
    ['Sev Puri Batata Platter', 'Flat crisp puris loaded with potato, chutneys & fine sev', 10, true, false],
    ['Dahi Puri (Stuffed)', 'Sweet-spicy bite-sized puris bursting with dahi & pomegranate', 10, true, false],
    ['Lucknowi Basket Chaat', 'Edible crispy potato tokri overflowing with spicy fillings', 20, true, true],
    ['Matar Kulcha Live Tawa', 'Tangy yellow pea ragda paired with buttered soft kulchas', 15, false, false],
    ['Indori Moong Dal Kachori', 'Flaky golden kachoris filled with spiced moong dal', 0, true, false],
    ['Pyaaz Kachori (Jaipuri)', 'Crispy royal onion-spiced kachori with sweet imli dip', 10, false, false],
    ['Ram Ladoo with Mooli Lachha', 'Warm moong-dal fritters topped with grated radish & chutney', 15, true, false],
    ['Chole Samosa Chaat', 'Crushed Punjabi samosa drenched in warm chole & chutneys', 0, true, false],
    ['Mumbai Pav Bhaji Live', 'Butter-loaded mashed veggie bhaji with toasted soft pav', 15, false, true],
    ['Vada Pav with Fried Chilli', 'Crisp batata vada tucked in garlic-chutney buttered pav', 10, false, false],
    ['Dabeli Kutchi Live', 'Sweet-spicy potato filling with pomegranate & roasted peanuts', 15, true, false],
    ['Punjabi Aloo Chana Chaat', 'Tangy spiced chickpea-potato salad tossed in lime & chaat masala', 0, true, false],
    ['Shakarkandi Roasted Chaat', 'Charcoal-roasted sweet potato glazed with lime & masala', 10, true, false],
    ['Bhutta Masala Corn Cup', 'Steamed buttery sweet corn tossed with lemon & peri-peri', 0, true, false],
    ['Kanji Vada (Rajasthani)', 'Lentil dumplings steeped in tangy mustard-spiced kanji', 15, true, false],
    ['Banarasi Tamatar Chaat', 'Signature Varanasi spiced tomato mash served hot in kulhad', 20, false, true],
    ['Jhalmuri Kolkata Express', 'Mustard-oil tossed puffed rice with roasted nuts & green chilli', 10, false, false],
  ],

  // 5. Veg Indian Starters (26)
  'veg-starters': [
    ['Paneer Tikka Angara', 'Charcoal-smoked cottage cheese cubes in spiced hung curd', 15, true, true],
    ['Malai Paneer Tikka', 'Creamy cashew-cardamom marinated soft grilled paneer', 20, true, true],
    ['Achari Paneer Tikka', 'Pickled mustard & kalonji spiced smoky tandoori paneer', 15, true, false],
    ['Hariyali Paneer Tikka', 'Fresh mint, spinach & coriander marinated grilled paneer', 15, true, false],
    ['Hara Bhara Kebab', 'Spinach, green pea & potato crisp patties studded with cashew', 0, true, true],
    ['Dahi Ke Sholay', 'Crisp bread pockets stuffed with spiced hung curd & herbs', 20, true, true],
    ['Dahi Ke Kebab', 'Velvety melt-in-mouth hung curd & cardamom fried cutlets', 20, true, true],
    ['Crispy Corn Salt & Pepper', 'Golden crunchy corn kernels tossed with chilli & spring onion', 0, false, true],
    ['Veg Seekh Kebab', 'Minced garden veggies & paneer skewered and flame-grilled', 0, true, false],
    ['Soya Malai Chaap Tandoori', 'Tender grilled soya chaap coated in rich cream & butter', 15, true, true],
    ['Afghani Soya Chaap', 'Mildly spiced cashew-cream marinated charcoal chaap', 15, true, false],
    ['Tandoori Stuffed Mushroom', 'Juicy button mushrooms filled with spiced cheese & baked', 20, false, true],
    ['Cheese Corn Balls', 'Crispy golden bites bursting with molten cheese & sweet corn', 15, true, true],
    ['Kurkure Paneer Fingers', 'Crunchy cornflake-coated paneer strips with mint mayo', 15, true, false],
    ['Subz Galouti Kebab', 'Melt-in-mouth Lucknowi minced veg kebab on mini ulte-tawe paratha', 25, true, true],
    ['Chilli Paneer Dry', 'Crispy paneer tossed with bell peppers & spicy garlic-soy glaze', 15, false, true],
    ['Cocktail Veg Spring Rolls', 'Crunchy thin-wrap rolls packed with seasoned Asian veggies', 0, false, true],
    ['Assorted Mini Pakora Platter', 'Crisp paneer, gobhi, mirchi & palak gram-flour fritters', 0, true, false],
    ['Tandoori Baby Potato', 'Spiced charred baby aloo tossed in butter & chaat masala', 0, true, false],
    ['Stuffed Aloo Nazakat', 'Scooped crispy potatoes filled with khoya, paneer & dry fruits', 20, true, false],
    ['Sabudana Vada Crisp', 'Golden sago-peanut fritters served with sweet curd dip', 0, true, false],
    ['Corn Cheese Cigar Rolls', 'Crisp pastry cigars filled with herbed molten cheese & corn', 20, true, true],
    ['Rajma Galouti Mini Bites', 'Protein-rich spiced red-bean kebabs infused with clove smoke', 15, true, false],
    ['Honey Chilli Lotus Stem', 'Crispy fried kamal kakdi tossed in sweet sesame-chilli glaze', 25, true, false],
    ['Punjabi Moong Dal Vada', 'Crisp golden lentil nuggets with fresh green chutney', 0, true, false],
    ['Tandoori Pineapple Skewers', 'Caramelized honey-chilli grilled pineapple chunks', 15, true, false],
  ],

  // 6. Non-Veg Indian Starters (24)
  'non-veg-starters': [
    ['Tandoori Murgh (Full/Half)', 'Iconic charcoal-roasted bone-in chicken in red yoghurt spice', 45, false, true, false],
    ['Chicken Tikka Classic', 'Tender boneless chicken skewers marinated in Kashmiri chilli', 45, false, true, false],
    ['Murgh Malai Tikka', 'Silky cream, cheese & cardamom marinated tender chicken bites', 50, false, true, false],
    ['Reshmi Chicken Kebab', 'Soft almond-cream spiced skewered kebabs cooked over embers', 50, false, true, false],
    ['Chicken Seekh Kebab', 'Juicy minced spiced chicken skewers glazed with desi ghee', 45, false, true, false],
    ['Murgh Hariyali Tikka', 'Vibrant mint, basil & coriander marinated grilled chicken', 45, false, false, false],
    ['Pahadi Chicken Tikka', 'Kumaoni herb & green chilli charred smoky chicken chunks', 45, false, false, false],
    ['Chicken Tangdi Kebab', 'Spiced roasted drumsticks wrapped in rich hung-curd marinade', 55, false, true, false],
    ['Afghani Murgh Roast', 'Mild velvety white-pepper cashew cream roasted chicken', 50, false, false, false],
    ['Mutton Seekh Kebab', 'Royal hand-minced lamb skewers infused with fresh mint & spices', 70, false, true, false],
    ['Lucknowi Mutton Galouti Kebab', 'Iconic melt-in-mouth spiced lamb patties on saffron paratha', 85, false, true, false],
    ['Mutton Boti Kebab', 'Tender slow-marinated lamb chunks seared on charcoal grill', 75, false, false, false],
    ['Amritsari Fish Fry', 'Ajwain-besan crisp fried river fish served with mint dip', 65, false, true, false],
    ['Fish Tikka Ajwaini', 'Boneless flaky fish fillets marinated in carom & hung curd', 65, false, true, false],
    ['Kasundi Mustard Fish Tikka', 'Bengali pungent mustard marinated delicate grilled fish', 65, false, false, false],
    ['Tandoori Garlic Prawns', 'Jumbo prawns brushed with garlic butter & smoky chilli rub', 95, false, true, false],
    ['Golden Crispy Prawns', 'Lightly battered crunchy prawns served with sweet chilli dip', 90, false, false, false],
    ['Chicken Lollipop (Drums of Heaven)', 'Crisp frenched wings tossed in fiery Schezwan glaze', 45, false, true, false],
    ['Chilli Chicken Dry', 'Classic wok-tossed crispy chicken with capsicum & green chilli', 45, false, true, false],
    ['Chicken 65 Hyderabadi', 'Curry-leaf & crushed chilli tempered spicy crisp chicken', 45, false, false, false],
    ['Pepper Chicken Roast', 'South Indian freshly cracked black pepper seared chicken bites', 45, false, false, false],
    ['Chicken Pakora Punjabi', 'Crunchy spiced gram-flour battered tender chicken strips', 40, false, false, false],
    ['Mutton Shami Kebab', 'Silky chana-dal and tender lamb pan-seared royal patties', 70, false, false, false],
    ['Egg Bhurji Tartlets', 'Mini spiced scrambled egg bites in crisp savoury shells', 25, false, false, false],
  ],

  // 7. Indian Breads & Parathas (24)
  'breads': [
    ['Butter Naan', 'Soft leavened clay-oven flatbread brushed with melted butter', 0, true, true],
    ['Garlic Coriander Naan', 'Tandoori naan topped with toasted minced garlic & butter', 0, false, true],
    ['Plain Tandoori Roti', 'Whole-wheat clay-oven roti crisp on edges & soft inside', 0, true, true],
    ['Butter Tandoori Roti', 'Freshly baked wheat roti finished with warm butter', 0, true, true],
    ['Laccha Paratha (Flaky)', 'Multi-layered crisp whole-wheat spiral bread cooked in ghee', 0, true, true],
    ['Pudina Laccha Paratha', 'Flaky tandoori paratha dusted with dried fragrant mint', 0, true, false],
    ['Missi Roti (Spiced)', 'Gram-flour & wheat bread seasoned with ajwain & herbs', 0, true, true],
    ['Roomali Roti (Live Hand-Tossed)', 'Paper-thin handkerchief flatbread tossed live on inverted tawa', 10, true, true],
    ['Stuffed Amritsari Kulcha', 'Crisp layered kulcha packed with spiced potato & herbs', 15, false, true],
    ['Paneer Kulcha', 'Soft tandoori kulcha stuffed with seasoned grated paneer', 15, true, false],
    ['Cheese Chilli Garlic Naan', 'Indulgent naan loaded with molten cheese, garlic & herbs', 20, false, true],
    ['Shahi Kashmiri Naan', 'Sweet royal naan studded with nuts, raisins & cherries', 20, true, false],
    ['Ajwaini Poori', 'Golden puffed wheat pooris scented with carom seeds', 0, true, true],
    ['Palak Poori', 'Vibrant green spinach-kneaded festive puffed pooris', 0, true, false],
    ['Bedmi Dal Poori', 'Crispy spiced urad-dal stuffed poori served hot', 10, true, false],
    ['Bhatura (Fluffy)', 'Light fermented golden fried bread paired with pindi chole', 0, true, true],
    ['Makki Di Roti', 'Rustic golden cornmeal flatbread brushed with white butter', 10, true, false],
    ['Bajra Roti (Desi Ghee)', 'Traditional pearl-millet flatbread finished with pure ghee', 10, true, false],
    ['Jowar Bhakri', 'Wholesome gluten-free sorghum flatbread served warm', 10, true, false],
    ['Aloo Stuffed Paratha', 'Homestyle ghee-roasted flatbread stuffed with spiced potato', 10, true, false],
    ['Gobhi Paratha', 'Crisp wheat paratha filled with spiced grated cauliflower', 10, true, false],
    ['Malabar Coin Parotta', 'Mini flaky spiral layered South Indian griddle breads', 15, true, false],
    ['Sheermal (Saffron Bread)', 'Sweet royal Lucknowi bread glazed with saffron milk', 20, true, true],
    ['Warqi Paratha (Royal)', 'Ultra-flaky puff-pastry-like layered Awadhi bread', 15, true, false],
  ],

  // 8. Rice, Pulao & Biryani (24)
  'rice-biryani': [
    ['Jeera Basmati Pulao', 'Fluffy long-grain aged basmati tempered with golden cumin', 0, true, true],
    ['Steamed Basmati Rice', 'Aromatic plain white aged basmati steamed to perfection', 0, true, false],
    ['Matar Pulao', 'Fragrant green peas & whole-spice tempered wedding rice', 0, true, true],
    ['Subz Navratan Pulao', 'Mild sweet pulao crowned with saffron, fruits & roasted nuts', 15, true, true],
    ['Kashmiri Pulao', 'Royal sweet basmati studded with dry fruits & pomegranate', 20, true, true],
    ['Peas & Paneer Pulao', 'Aromatic rice tossed with golden fried paneer & sweet peas', 10, true, false],
    ['Hyderabadi Veg Dum Biryani', 'Layered saffron basmati, veggies & mint slow-sealed in handi', 15, false, true],
    ['Subz Lucknowi Biryani', 'Delicate Awadhi aromatic pulao-style spiced veg biryani', 15, false, true],
    ['Paneer Tikka Biryani', 'Smoky charred paneer cubes layered with fragrant saffron rice', 20, true, true],
    ['Kathal (Jackfruit) Dum Biryani', 'Tender spiced young jackfruit dum-cooked in aged rice', 20, false, false],
    ['Soya Chaap Biryani', 'Rich marinated soya chunks layered in masala basmati', 15, false, false],
    ['Tawa Pulao (Mumbai Style)', 'Spicy buttery street-style rice tossed with pav bhaji masala', 10, false, false],
    ['Vegetable Tahiri', 'North Indian yellow spiced rice loaded with seasonal veggies', 0, true, false],
    ['Moong Dal Khichdi (Ghee Tadka)', 'Comforting slow-cooked lentil rice finished with pure ghee', 0, true, false],
    ['Curd Rice (South Indian)', 'Cooling tempered yogurt rice with mustard, curry leaf & grapes', 0, true, false],
    ['Lemon Rice (Chitranna)', 'Zesty golden turmeric rice tossed with peanuts & curry leaves', 0, true, false],
    ['Tamarind Puliyogare', 'Traditional tangy spiced South Indian festive rice', 0, true, false],
    ['Coconut Rice', 'Fragrant steamed rice tossed with fresh grated narial & cashews', 10, true, false],
    ['Ghee Rice (Nei Choru)', 'Fragrant Malabar rice cooked with desi ghee & fried onions', 10, false, false],
    ['Hyderabadi Chicken Dum Biryani', 'Classic saffron kacchi dum biryani with tender chicken pieces', 45, false, true, false],
    ['Lucknowi Chicken Biryani', 'Subtle rose-kewra infused Awadhi slow-cooked chicken rice', 45, false, true, false],
    ['Hyderabadi Mutton Dum Biryani', 'Royal slow-cooked lamb layered with fried onions & saffron', 75, false, true, false],
    ['Kolkata Mutton Biryani', 'Mild fragrant Bengali biryani with spiced potato & egg', 75, false, true, false],
    ['Prawn Coastal Biryani', 'Aromatic spiced coastal prawns dum-layered in basmati', 85, false, false, false],
  ],

  // 9. Dal, Kadhi & Lentils (22)
  'dal-lentils': [
    ['Dal Makhani (Slow Cooked)', 'Overnight-simmered black urad with butter, cream & kasuri methi', 0, true, true],
    ['Dal Tadka (Desi Ghee)', 'Yellow toor & moong dal finished with sizzling cumin-garlic tadka', 0, false, true],
    ['Dal Fry Punjabi', 'Creamy spiced yellow lentils tempered with onion & tomato', 0, false, true],
    ['Dal Bukhara Royal', '24-hour slow-charred creamy black lentil signature delicacy', 15, true, true],
    ['Panchmel Dal (Rajasthani)', 'Wholesome five-lentil blend finished with pure desi ghee', 10, true, true],
    ['Chana Dal Lauki', 'Nutritious split Bengal gram simmered with tender bottle gourd', 0, true, false],
    ['Amritsari Pindi Chole', 'Dark tea-leaf spiced dry chickpeas with tangy anardana', 0, true, true],
    ['Punjabi Chole Masala', 'Classic hearty chickpea curry simmered in robust tomato gravy', 0, false, true],
    ['Rajma Masala (Jammu Style)', 'Slow-cooked red kidney beans in rich spiced onion-tomato base', 0, false, true],
    ['Punjabi Kadhi Pakora', 'Tangy besan-curd gravy studded with soft onion fritters', 0, false, true],
    ['Gujarati Sweet Kadhi', 'Silky light sweet-spicy yogurt broth with curry leaf tadka', 0, true, false],
    ['Marwadi Gatta Kadhi', 'Spiced gram-flour dumplings simmered in Rajasthani dahi gravy', 10, true, false],
    ['Sindhi Sai Bhaji Dal', 'Iron-rich spinach, chana dal & vegetable tangy comfort stew', 0, true, false],
    ['Lasooni Dal Palak', 'Spinach & yellow lentil harmony infused with golden garlic', 0, false, false],
    ['Dal Sultani', 'Royal Lucknowi cream & smoked-clove flavored yellow moong dal', 15, true, false],
    ['Dal Baati Churma Lentil', 'Rich spicy traditional dal paired with ghee-dipped baati', 20, true, true],
    ['Kala Chana Masala', 'Robust dry-spiced black chickpea curry with ginger juliennes', 0, true, false],
    ['Lobia Masala (Black-Eyed Peas)', 'Earthy homestyle lobia simmered in tangy tomato spice', 0, true, false],
    ['Sookhi Urad Dal', 'Fluffy spiced dry white urad tempered with hing & red chilli', 0, true, false],
    ['Bengali Cholar Dal', 'Sweet-spiced Bengal gram studded with golden coconut bits', 10, true, true],
    ['Hyderabadi Khatti Dal', 'Tangy tamarind & raw mango yellow lentil curry', 0, true, false],
    ['Double Tadka Moong Dal', 'Light nutritious lentil finished with dual spice tempering', 0, true, false],
  ],

  // 10. North Indian Veg Curries (28)
  'north-veg-curries': [
    ['Paneer Butter Masala', 'Cottage cheese simmered in silky tomato-butter-cashew gravy', 0, true, true],
    ['Shahi Paneer', 'Royal saffron, cream & khoya-enriched mildly sweet paneer curry', 0, true, true],
    ['Kadhai Paneer', 'Wok-tossed paneer with bell peppers & freshly pounded spices', 0, false, true],
    ['Paneer Lababdar', 'Rich creamy tomato-onion gravy with grated paneer & cream swirl', 15, false, true],
    ['Palak Paneer', 'Vibrant smooth spinach gravy studded with soft paneer cubes', 0, true, true],
    ['Matar Paneer', 'Classic sweet green peas & soft paneer in homestyle gravy', 0, false, true],
    ['Paneer Pasanda', 'Stuffed golden paneer triangles simmered in royal nut gravy', 25, true, true],
    ['Paneer Do Pyaza', 'Double-onion spiced semi-dry cottage cheese delicacy', 10, false, false],
    ['Paneer Bhurji Masala', 'Crumbled soft paneer scrambled with tomato, spices & butter', 15, false, false],
    ['Malai Kofta (White Gravy)', 'Velvety khoya-paneer dumplings in sweet saffron-cashew sauce', 15, true, true],
    ['Nargisi Veg Kofta', 'Royal stuffed paneer-spinach koftas in spiced golden gravy', 20, true, false],
    ['Navratan Korma', 'Nine-gem vegetable medley simmered in rich cream & nut sauce', 15, true, true],
    ['Mix Vegetable Jalfrezi', 'Seasonal garden veggies tossed in tangy spiced tomato masala', 0, true, false],
    ['Seasonal Dry Mix Veg', 'Lightly spiced cauliflower, beans, carrot, peas & paneer', 0, true, true],
    ['Aloo Gobhi Adraki', 'Crispy florets & potatoes tossed with fresh ginger & spices', 0, true, true],
    ['Dum Aloo Kashmiri', 'Baby potatoes slow-cooked in aromatic fennel-yoghurt red gravy', 10, true, true],
    ['Banarasi Stuffed Dum Aloo', 'Scooped potatoes filled with paneer & dry fruits in rich gravy', 20, true, true],
    ['Jeera Aloo', 'Golden tossed baby potatoes tempered with roasted cumin & coriander', 0, true, false],
    ['Matar Mushroom Masala', 'Juicy button mushrooms & sweet peas in thick spiced gravy', 10, false, true],
    ['Kadhai Mushroom', 'Crunchy capsicum & button mushrooms in smoky roasted spices', 10, false, false],
    ['Soya Chaap Butter Masala', 'Tender soya pieces simmered in creamy tomato-cashew sauce', 10, false, true],
    ['Methi Malai Matar', 'Delicate fenugreek leaves & sweet peas in mild creamy gravy', 15, true, true],
    ['Bhindi Do Pyaza (Crispy)', 'Fresh crisp okra tossed with caramelized onions & dry mango', 0, false, false],
    ['Baingan Bharta', 'Charcoal-smoked mashed eggplant cooked with peas & spices', 0, false, false],
    ['Tawa Subz Masala', 'Live griddle tossed assorted veggies & paneer in rich masala', 15, false, true],
    ['Kaju Curry Shahi', 'Whole golden roasted cashews simmered in rich cream-tomato gravy', 30, true, true],
    ['Corn Palak Creamy', 'Sweet golden corn folded inside silky spiced spinach sauce', 10, true, false],
    ['Aloo Matar Tamatar (No Onion)', 'Traditional auspicious sattvik wedding potato-pea curry', 0, true, false],
  ],

  // 11. North Indian Non-Veg Curries (24)
  'north-non-veg-curries': [
    ['Butter Chicken (Murgh Makhani)', 'Iconic tandoori chicken simmered in smoky butter-tomato gravy', 55, false, true, false],
    ['Kadhai Chicken', 'Tender chicken cooked with capsicum & freshly crushed spices', 50, false, true, false],
    ['Chicken Tikka Masala', 'Charred boneless chicken cubes in bold creamy masala sauce', 55, false, true, false],
    ['Chicken Changezi', 'Rich Old Delhi style milk, cashew & spiced tomato roast curry', 55, false, true, false],
    ['Chicken Lababdar', 'Creamy mildly sweet gravy infused with smoky chicken chunks', 55, false, false, false],
    ['Murgh Rara', 'Unique dual-texture bone-in chicken in spiced chicken keema gravy', 65, false, true, false],
    ['Chicken Korma Shahi', 'Fragrant kewra, almond & browned-onion royal Mughlai curry', 55, false, true, false],
    ['Chicken Do Pyaza', 'Hearty double-onion tangy tomato spiced tender chicken', 50, false, false, false],
    ['Home-Style Punjabi Chicken Curry', 'Rustic golden thin-gravy chicken finished with fresh coriander', 45, false, false, false],
    ['Chicken Kali Mirch', 'Velvety white cashew-cream gravy spiked with black pepper', 55, false, false, false],
    ['Murgh Musallam (Royal)', 'Slow-braised whole/half spiced chicken with saffron & dry fruits', 75, false, true, false],
    ['Kashmiri Mutton Rogan Josh', 'Tender lamb braised with Kashmiri red chilli, fennel & ghee', 85, false, true, false],
    ['Mutton Korma Lucknowi', 'Silky slow-cooked lamb steeped in almond, saffron & curd', 85, false, true, false],
    ['Mutton Rara Punjabi', 'Rich tender mutton pieces cooked in thick spiced keema masala', 95, false, true, false],
    ['Nihari Mutton (Slow Simmered)', 'Overnight bone-in lamb stew scented with long pepper & rose', 95, false, true, false],
    ['Bhuna Gosht', 'Dry-reduced intensely spiced slow-roasted tender lamb chunks', 85, false, false, false],
    ['Laal Maas (Rajasthani)', 'Fiery Mathania red chilli smoky royal lamb curry', 90, false, true, false],
    ['Keema Matar Masala', 'Minced spiced lamb simmered with sweet green peas & ginger', 75, false, false, false],
    ['Champaran Handi Mutton', 'Clay-pot sealed slow-cooked Bihari aromatic garlic mutton', 95, false, true, false],
    ['Fish Curry Mustard (Bihari/Bengali)', 'Flaky river fish simmered in tangy yellow mustard gravy', 65, false, false, false],
    ['Goan Fish Curry', 'Tangy kokum & coconut milk simmered coastal fish delicacy', 70, false, false, false],
    ['Prawn Malai Curry', 'Jumbo prawns gently poached in rich Bengali coconut cream', 95, false, true, false],
    ['Dhaba Egg Curry', 'Boiled golden fried eggs simmered in spicy onion-tomato masala', 25, false, false, false],
    ['Egg Masala Lababdar', 'Rich creamy tomato gravy topped with halved spiced eggs', 30, false, false, false],
  ],

  // 12. South Indian Specialities (24)
  'south-indian': [
    ['Crispy Masala Dosa (Live)', 'Golden fermented rice crepe filled with spiced potato masala', 0, true, true],
    ['Mysore Masala Dosa', 'Spicy red-chutney smeared crisp dosa loaded with aloo bhaji', 10, false, true],
    ['Ghee Roast Paper Dosa', 'Ultra-crisp towering ghee-brushed South Indian crepe', 15, true, true],
    ['Paneer Cheese Dosa', 'Fusion crisp dosa layered with spiced paneer & melted cheese', 20, true, false],
    ['Rava Onion Dosa', 'Lacy crunchy semolina crepe speckled with green chillies', 10, false, false],
    ['Steamed Fluffy Idli', 'Pillow-soft fermented rice cakes served with sambar & chutney', 0, true, true],
    ['Ghee Podi Mini Idli', 'Bite-sized idlis tossed in fiery gunpowder spice & pure ghee', 10, true, true],
    ['Kanchipuram Spiced Idli', 'Aromatic cumin, black pepper & ginger steamed temple idlis', 10, true, false],
    ['Medu Vada (Crispy)', 'Golden crunchy urad-dal doughnuts with silky coconut chutney', 0, true, true],
    ['Onion Tomato Uttapam', 'Thick soft lentil-rice pancake topped with veggies & herbs', 0, false, true],
    ['Mini Cocktail Uttapam', 'Assorted bite-sized uttapams topped with corn, paneer & tomato', 10, true, false],
    ['Classic Vegetable Sambar', 'Tangy tamarind lentil stew loaded with drumsticks & shallots', 0, false, true],
    ['Malabar Appam & Veg Stew', 'Lacy soft-centered rice hoppers with mild coconut milk stew', 20, true, true],
    ['Pesarattu (Moong Dosa)', 'Nutritious Andhra green moong crepe with ginger chutney', 10, true, false],
    ['Bisi Bele Bath', 'Karnataka comforting spiced lentil-rice-vegetable ghee bowl', 15, true, true],
    ['Rasam Tomato Pepper', 'Warm tangy tamarind-pepper digestive broth served in cups', 0, true, false],
    ['Avial Kerala Medley', 'Mixed veggies simmered in creamy coconut-curd-curry leaf sauce', 15, true, false],
    ['Kuzhi Paniyaram', 'Crisp exterior golden spheres made in traditional iron pan', 10, true, false],
    ['Rava Upma (Ghee Cashew)', 'Fluffy roasted semolina tempered with mustard, cashews & ghee', 0, true, false],
    ['Idiyappam (String Hoppers)', 'Delicate steamed rice noodle nests served with sweetened milk', 15, true, false],
    ['Karaikudi Chettinad Veg Curry', 'Bold roasted coconut & black-pepper Tamil Nadu vegetable curry', 15, false, false],
    ['Kothu Parotta Live Veg', 'Chopped flaky parotta tossed live on griddle with spicy salna', 20, false, true],
    ['Chicken Chettinad', 'Fiery aromatic freshly ground spice & coconut Tamil chicken', 55, false, true, false],
    ['Malabar Fish Moilee', 'Delicate turmeric & coconut milk poached Kerala fish stew', 70, false, false, false],
  ],

  // 13. East & North-East Indian (22)
  'east-northeast': [
    ['Litti Chokha (Live Coal)', 'Bihari roasted sattu-stuffed wheat balls dipped in desi ghee', 15, false, true],
    ['Bengali Luchi & Aloor Dom', 'Fluffy white fried pooris with sweet-spiced baby potatoes', 10, true, true],
    ['Shukto (Traditional Medley)', 'Mildly bitter-sweet Bengali wedding vegetable cream stew', 15, true, true],
    ['Dhokar Dalna', 'Spiced golden lentil cakes simmered in cumin-tomato gravy', 15, true, false],
    ['Mochar Ghonto', 'Delicate banana-blossom curry studded with coconut & ghee', 20, true, false],
    ['Begun Bhaja (Crispy)', 'Golden spiced fried eggplant medallions served warm', 0, true, false],
    ['Aloo Posto (Poppy Seed)', 'Classic Bengali potatoes coated in nutty white khus-khus paste', 20, true, true],
    ['Kosha Mangsho (Mutton)', 'Slow-caramelized rich dark Bengali spiced lamb delicacy', 90, false, true, false],
    ['Shorshe Ilish / Fish', 'Delicate fish steamed in pungent mustard-green chilli sauce', 75, false, true, false],
    ['Chingri Malai Curry', 'Silky Bengali coconut-cream prawns kissed with whole garam masala', 95, false, true, false],
    ['Pakhala Bhata Platter', 'Cooling Odia fermented rice with crispy bhaja accompaniments', 10, true, false],
    ['Dalma (Odia Temple Stew)', 'Wholesome roasted lentil & seasonal veggie spiced dish', 0, true, false],
    ['Assamese Khar & Aloo Pitika', 'Authentic light North-East comfort mash with mustard oil', 10, false, false],
    ['Masor Tenga (Assamese Fish)', 'Light tangy tomato-lemon fish broth bursting with freshness', 65, false, false, false],
    ['Darjeeling Veg Steamed Momos', 'Thin-wrapped juicy dumplings served with fiery tomato achar', 10, false, true],
    ['Sikkimese Thukpa Soup', 'Hearty Himalayan spiced noodle-vegetable comforting broth', 15, false, false],
    ['Jhol Momo (Nepali Sesame)', 'Steamed momos swimming in tangy roasted sesame-tomato broth', 20, false, true],
    ['Eromba (Manipuri Style Veg)', 'Fragrant mild herb-and-potato North-East rustic mash', 15, true, false],
    ['Kharzi / Sattu Paratha', 'Stuffed spiced roasted gram-flour flatbread brushed with ghee', 10, false, false],
    ['Sattu Cool Sharbat', 'Earthy Bihari roasted chickpea energy drink with lemon & mint', 0, true, false],
    ['Pitha Assamese Rice Cakes', 'Steamed festive rice flour parcels filled with sweet coconut', 15, true, false],
    ['Bengali Vegetable Chop', 'Crisp beetroot-carrot spiced cutlets coated in breadcrumbs', 0, true, true],
  ],

  // 14. West & Central Indian (24)
  'west-central': [
    ['Dal Baati Churma (Rajasthani)', 'Baked wheat baatis dipped in ghee with Panchmel dal & churma', 25, true, true],
    ['Gatte Ki Sabzi', 'Steamed besan cylinders simmered in tangy spiced curd gravy', 10, true, true],
    ['Ker Sangri (Royal Desert)', 'Heritage Rajasthani desert beans & berries tempered with red chilli', 25, true, true],
    ['Papad Ki Sabzi', 'Crisp roasted papads simmered in lightly spiced yogurt curry', 0, true, false],
    ['Khaman Dhokla (Steamed)', 'Soft spongy yellow gram-flour cakes with sweet mustard tadka', 0, true, true],
    ['Khandvi Rolls', 'Silky paper-thin rolled gram-flour pinwheels with coconut', 10, true, true],
    ['Undhiyu (Gujarati Winter)', 'Slow-cooked medley of roots, beans & fenugreek muthiya dumplings', 20, true, true],
    ['Gujarati Fafda & Jalebi', 'Crispy savoury strips paired with warm saffron syrupy jalebi', 15, true, true],
    ['Thepla (Methi Flatbread)', 'Soft spiced fenugreek wheat flatbreads ideal for grazing', 0, true, false],
    ['Bhakri & Sev Tamatar', 'Tangy Kathiyawadi tomato curry topped with crisp thick sev', 10, false, false],
    ['Ringan No Olo', 'Smoky roasted brinjal mash tempered with green garlic', 10, false, false],
    ['Puran Poli (Sweet Ghee)', 'Golden flatbread stuffed with cardamom-jaggery chana dal', 15, true, true],
    ['Kothimbir Vadi', 'Crispy Maharashtrian steamed & fried coriander besan bites', 10, true, false],
    ['Misal Pav (Kolhapuri)', 'Spicy sprouted moth curry topped with farsan, served with pav', 15, false, true],
    ['Pithla Bhakri', 'Rustic spiced gram-flour gravy served with soft jowar bhakri', 10, false, false],
    ['Bharli Vangi', 'Baby eggplants stuffed with roasted peanut-coconut masala', 15, true, false],
    ['Indori Poha Jalebi', 'Steamed flattened rice topped with pomegranate, jeeravan & sev', 0, true, true],
    ['Bhutte Ka Kees (Indore)', 'Creamy grated sweet corn tempered with mustard, milk & ghee', 15, true, true],
    ['Malwa Dal Bafla', 'Boiled & baked soft golden baflas drenched in pure cow ghee', 25, true, true],
    ['Sabudana Khichdi (Indori)', 'Non-sticky pearly sago tossed with roasted peanuts & lemon', 0, true, true],
    ['Goan Veg Xacuti', 'Aromatic roasted coconut, poppy & whole-spice coastal curry', 15, false, false],
    ['Goan Chicken Vindaloo', 'Tangy vinegar, garlic & Kashmiri chilli classic Goan curry', 60, false, false, false],
    ['Kolhapuri Veg Masala', 'Fiery sesame-coconut red spiced Maharashtrian medley', 10, false, false],
    ['Punjabi/Malwa Shrikhand Puri', 'Velvety saffron-cardamom hung curd paired with warm pooris', 15, true, true],
  ],

  // 15. Indo-Chinese & Asian (24)
  'indo-chinese': [
    ['Veg Hakka Noodles', 'Wok-tossed noodles with crisp shredded cabbage, carrot & peppers', 0, false, true],
    ['Chilli Garlic Noodles', 'Fiery tossed noodles infused with golden burnt garlic & chilli', 10, false, true],
    ['Schezwan Veg Noodles', 'Smoky spicy red Schezwan pepper sauce wok-fried noodles', 10, false, false],
    ['Singapore Veg Noodles', 'Curry-spiced thin vermicelli noodles with colorful bell peppers', 15, false, false],
    ['Veg Fried Rice', 'Fluffy long-grain rice wok-tossed with veggies & light soy', 0, false, true],
    ['Schezwan Fried Rice', 'Bold spiced Indo-Chinese rice speckled with spring onions', 10, false, false],
    ['Burnt Garlic Fried Rice', 'Aromatic rice kissed with crispy browned garlic chips', 10, false, false],
    ['Veg Manchurian Gravy', 'Crispy vegetable balls drenched in dark garlic-soy glossy gravy', 0, false, true],
    ['Veg Manchurian Dry', 'Crunchy spiced veggie dumplings tossed with spring onion', 0, false, true],
    ['Chilli Paneer Gravy', 'Golden paneer cubes with capsicum in tangy spicy Asian sauce', 15, false, true],
    ['Gobhi Manchurian Crispy', 'Crunchy battered cauliflower tossed in sweet-spicy glaze', 0, false, false],
    ['Honey Chilli Potato', 'Crispy sesame-coated potato fries glazed in sweet red chilli', 10, false, true],
    ['Crispy Baby Corn Chilli', 'Golden crunchy baby corn tossed with peppers & scallions', 15, false, false],
    ['Veg Thai Green Curry & Rice', 'Fragrant coconut-basil-lemongrass curry with jasmine rice', 30, false, true],
    ['Veg Thai Red Curry & Rice', 'Mildly spicy aromatic red curry paste coconut gravy', 30, false, false],
    ['Crispy Veg Wontons', 'Thin fried pastry parcels filled with seasoned Asian veggies', 15, false, false],
    ['American Chopsuey (Veg)', 'Crispy fried noodle nest topped with sweet-tangy veg sauce', 15, false, false],
    ['Pan-Tossed Veg Momos', 'Golden seared dumplings coated in spicy Schezwan butter glaze', 15, false, true],
    ['Veg Bao Buns (Asian)', 'Fluffy steamed white buns stuffed with glazed crispy paneer', 30, false, true],
    ['Asian Stir-Fry Broccoli & Corn', 'Crunchy greens tossed in light ginger-sesame oysterless glaze', 20, true, false],
    ['Chicken Hakka Noodles', 'Wok-charred noodles tossed with tender shredded chicken & soy', 35, false, true, false],
    ['Chicken Fried Rice', 'Classic Indo-Chinese egg & tender chicken savoury fried rice', 35, false, true, false],
    ['Chicken Manchurian Gravy', 'Juicy fried chicken bites simmered in glossy garlic-soy sauce', 40, false, false, false],
    ['Schezwan Chilli Prawns', 'Succulent wok-tossed prawns coated in spicy red Asian glaze', 80, false, false, false],
  ],

  // 16. Live Counters & Global Food (24)
  'live-global': [
    ['Live Wood-Fired Margherita Pizza', 'Thin hand-stretched crust baked live with mozzarella & basil', 25, true, true],
    ['Farmhouse Loaded Thin-Crust Pizza', 'Artisan pizza topped with olives, corn, peppers & mushrooms', 30, false, true],
    ['White Sauce Alfredo Pasta (Live)', 'Penne cooked live in creamy garlic-herb parmesan cheese sauce', 20, false, true],
    ['Red Arrabbiata Pasta (Live)', 'Spicy crushed tomato, olive oil, basil & chilli flakes penne', 20, false, true],
    ['Pink Sauce Baked Pasta', 'Chef-special fusion cream & tomato sauce baked with mozzarella', 25, false, true],
    ['Mexican Nachos Cheese Bar', 'Crisp corn tortillas piled with salsa, jalapenos & warm queso', 20, true, true],
    ['Live Veg Tacos & Quesadillas', 'Grilled tortillas stuffed with spiced beans, corn & cheddar', 25, false, false],
    ['Mexican Burrito Bowl', 'Cilantro rice, rajma, guacamole, sour cream & crisp salsa', 30, false, false],
    ['Lebanese Falafel & Hummus Pita', 'Crisp chickpea patties wrapped in soft pita with garlic tahini', 25, false, true],
    ['Live Paneer Shawarma Roll', 'Smoky grilled spiced paneer carved into soft garlic wrap', 25, false, true],
    ['Classic Veg Slider Burger', 'Soft brioche mini buns with crispy herb patty & cheese melt', 20, true, true],
    ['Gourmet Cheese Fondue Station', 'Warm Swiss-style cheese pot with bread cubes & veggies', 35, true, true],
    ['Classic Veg Sizzler Platter', 'Smoking cast-iron platter with cutlet, rice, fries & pepper sauce', 35, false, true],
    ['Mac & Cheese Mini Cups', 'Indulgent baked elbow macaroni folded in creamy cheddar', 20, true, false],
    ['Loaded Peri-Peri French Fries', 'Crisp golden fries drizzled with liquid cheese & jalapenos', 15, true, false],
    ['Grilled Panini Sandwiches', 'Toasted Italian pressed bread with pesto, veggies & mozzarella', 20, false, false],
    ['Bruschetta Trio Platter', 'Toasted baguette topped with tomato-basil, mushroom & olive', 25, false, false],
    ['Live Sushi Counter (Veg)', 'Hand-rolled avocado, cucumber & mango maki with wasabi & soy', 45, true, true],
    ['Veg Lasagna Baked', 'Layered pasta sheets, roasted veggies, marinara & golden cheese', 30, false, true],
    ['Garlic Herb Cheese Pull Bread', 'Warm tear-and-share loaf overflowing with buttery mozzarella', 20, false, false],
    ['Mediterranean Mezze Platter', 'Hummus, baba ghanoush, pita chips, olives & pickled veggies', 30, false, true],
    ['Live Crepe & Savoury Waffle', 'Warm herb-cheese crepes customized live with toppings', 25, true, false],
    ['Chicken Shawarma Live Spit', 'Authentic carved spiced chicken wrap with garlic toum sauce', 45, false, true, false],
    ['Chicken Tikka Wood-Fired Pizza', 'Smoky tandoori chicken & onion crispy oven-baked pizza', 50, false, true, false],
  ],

  // 17. Breakfast & Brunch (22)
  'breakfast-brunch': [
    ['Chole Bhature Classic Morning', 'Fluffy hot bhaturas paired with tangy spiced Amritsari chole', 0, false, true],
    ['Poori Aloo Sabzi (Halwai)', 'Golden crisp pooris with fragrant hing-jeera boiled aloo', 0, true, true],
    ['Kanda / Indori Poha', 'Fluffy flattened rice garnished with peanuts, lemon & sev', 0, true, true],
    ['Veg Upma with Chutney', 'Warm savoury semolina tempered with curry leaves & cashews', 0, true, false],
    ['Live Masala Omelette Station', 'Fluffy made-to-order eggs with toast & butter (Optional)', 20, false, false, false],
    ['Fresh Stuffed Aloo Paratha', 'Tandoori/tawa wheat paratha with fresh curd & mango pickle', 0, true, true],
    ['Paneer & Methi Paratha', 'Hearty stuffed morning flatbread finished with white butter', 15, true, false],
    ['Warm Veg Sandwich Club', 'Triple-layer toasted sandwich with coleslaw, cucumber & cheese', 10, true, true],
    ['Paneer Grilled Toastie', 'Spiced cottage cheese & herb toast served with tomato dip', 15, false, false],
    ['Baked Beans on Butter Toast', 'Classic continental warm tomato beans over crisp sourdough', 10, true, false],
    ['Fluffy Pancakes & Maple Syrup', 'Warm golden pancake stacks with honey, butter & berries', 20, true, true],
    ['Classic French Toast', 'Vanilla-cinnamon dipped golden toasted brioche slices', 15, true, false],
    ['Assorted Croissants & Danish', 'Flaky buttery bakery croissants with fruit jam & butter', 25, true, true],
    ['Cornflakes & Choco Muesli Bar', 'Crunchy cereals served with chilled/warm milk & dry fruits', 15, true, false],
    ['Savoury Vermicelli (Seviyan)', 'Light toasted semiya tossed with peas, carrots & mild spice', 0, true, false],
    ['Moong Dal Chilla (Live)', 'Healthy crispy yellow lentil crepes stuffed with grated paneer', 15, true, true],
    ['Besan Chilla & Chutney', 'Golden savoury gram-flour pancakes with green chilli & herbs', 0, true, false],
    ['Samosa & Jalebi Morning Combo', 'Crispy hot Punjabi samosa paired with warm saffron jalebi', 0, true, true],
    ['Fresh Seasonal Fruit Platter', 'Chilled watermelon, papaya, pineapple, kiwi & melon slices', 15, true, true],
    ['Yogurt Berry Parfait Cups', 'Creamy hung curd layered with honey, granola & fresh fruits', 20, true, false],
    ['Kachori Sabzi (UP Style)', 'Flaky khasta kachori served with tangy aloo-chana curry', 0, true, true],
    ['Freshly Squeezed Orange Juice', '100% pure chilled citrus morning juice with zero added sugar', 25, true, false],
  ],

  // 18. Milk & Chhena Sweets (24)
  'milk-chhena-sweets': [
    ['Hot Gulab Jamun', 'Golden fried khoya dumplings steeped in warm cardamom syrup', 0, true, true],
    ['Kala Jamun (Stuffed)', 'Rich dark caramelized khoya balls filled with pistachio-mawa', 10, true, true],
    ['Shahi Kesar Rasmalai', 'Silky flattened chhena discs soaked in saffron-almond milk', 15, true, true],
    ['Sponge White Rasgulla', 'Soft airy Bengali cottage-cheese balls in light sugar syrup', 0, true, true],
    ['Rajbhog (Stuffed Saffron)', 'Large golden saffron rasgullas filled with dry fruits & mawa', 15, true, true],
    ['Cham Cham (Malai)', 'Oval Bengali chhena delicacy piped with thick cream & pistachio', 15, true, false],
    ['Malai Sandwich', 'Layered pink-white chhena slices filled with rich sweet malai', 15, true, false],
    ['Chena Toast', 'Caramelized soft paneer squares topped with thick rabdi layer', 15, true, false],
    ['Kalakand (Milk Cake)', 'Grainy moist caramelized milk fudge dusted with cardamom', 15, true, true],
    ['Alwar Milk Cake', 'Rich dark-centered slow-reduced traditional caramelized milk sweet', 15, true, true],
    ['Mathura Peda', 'Caramelized brown khoya discs scented with nutmeg & elaichi', 10, true, false],
    ['Kesar Malai Peda', 'Soft creamy saffron milk fudge topped with slivered pistachio', 15, true, false],
    ['Malai Ghevar Slice', 'Crisp honeycomb disc generously crowned with rich rabdi', 25, true, true],
    ['Bengali Sandesh (Kesar)', 'Delicate melt-in-mouth fresh chhena sweet shaped elegantly', 15, true, false],
    ['Nolen Gur Sandesh', 'Winter date-palm jaggery infused authentic Kolkata chhena treat', 20, true, true],
    ['Mishti Doi (Kulhad)', 'Caramelized thick Bengali sweet curd set in earthen pots', 15, true, true],
    ['Malai Roll (Bengali)', 'Soft chhena sheets rolled around rich saffron cream filling', 15, true, false],
    ['Ras Kadam', 'Miniature white rasgulla encased in sweet dry-fruit khoya shell', 15, true, false],
    ['Malai Barfi', 'Pure snow-white milk reduction fudge finished with silver vark', 10, true, false],
    ['Chocolate Barfi (Two-Tone)', 'Dual-layer creamy milk & cocoa fudge loved by kids', 10, true, false],
    ['Doda Barfi (Punjabi)', 'Chewy dark caramelized cracked-wheat & milk nut fudge', 15, true, false],
    ['Khoya Paneer Roll', 'Velvety rolled mawa studded with almonds, saffron & raisins', 15, true, false],
    ['Chhena Murki', 'Bite-sized crispy sugar-coated cottage cheese cubes', 10, true, false],
    ['Angoori Rabdi Rasmalai', 'Miniature pearl rasgullas floating in thick saffron rabdi', 20, true, true],
  ],

  // 19. Halwa, Kheer & Traditional Sweets (22)
  'halwa-kheer': [
    ['Desi Ghee Moong Dal Halwa', 'Slow-roasted golden lentil wedding classic drenched in ghee', 20, true, true],
    ['Shahi Gajar Ka Halwa', 'Winter red carrots simmered in khoya, milk & roasted nuts', 15, true, true],
    ['Badam Ka Halwa', 'Rich stone-ground almond halwa cooked in pure cow ghee', 40, true, true],
    ['Suji Kesari Halwa', 'Warm saffron semolina pudding dotted with golden cashews', 0, true, false],
    ['Atta Kada Prasad Halwa', 'Soulful caramelized whole-wheat pure ghee temple halwa', 0, true, false],
    ['Lauki (Bottle Gourd) Halwa', 'Mild delicate green grated gourd halwa enriched with mawa', 15, true, false],
    ['Shakarkandi Halwa', 'Warm comforting sweet potato & cardamom fasting dessert', 15, true, false],
    ['Karachi Bombay Halwa', 'Glossy chewy saffron-ghee gelatinous nut-studded square', 15, true, false],
    ['Tirunelveli Wheat Halwa', 'Signature dark glossy slow-stirred South Indian ghee halwa', 20, true, false],
    ['Kesar Badam Rice Kheer', 'Chilled creamy slow-reduced milk & basmati rice dessert', 0, true, true],
    ['Shahi Rabdi (Lachha)', 'Thick layered malai strings chilled with saffron & pistachio', 20, true, true],
    ['Hot Jalebi with Chilled Rabdi', 'Crisp live saffron jalebis dipped & served over thick rabdi', 20, true, true],
    ['Imarti (Urad Dal)', 'Floral ruby-orange crispy lattice steeped in warm sugar syrup', 15, true, true],
    ['Malpua with Rabdi (Live)', 'Lacy ghee-fried sweet pancakes topped with creamy rabdi', 20, true, true],
    ['Shahi Tukda (Lucknowi)', 'Ghee-fried saffron bread crowned with rabdi & rose petals', 20, true, true],
    ['Phirni (Clay Matka)', 'Silky chilled ground-rice custard set in earthen shikoras', 15, true, true],
    ['Seviyan Muzaffar (Vermicelli)', 'Royal Eid-style ghee-roasted sweet noodles with khoya & nuts', 15, true, true],
    ['Sabudana Kheer', 'Delicate creamy tapioca pearl pudding scented with cardamom', 10, true, false],
    ['Makhana (Lotus Seed) Kheer', 'Creamy festive roasted fox-nut & saffron milk pudding', 15, true, true],
    ['Double Ka Meetha', 'Hyderabadi caramelized bread soaked in rose-cardamom milk', 20, true, false],
    ['Khubani Ka Meetha', 'Slow-stewed sweet apricots served warm with fresh cream', 25, true, true],
    ['Balushahi (Desi Ghee)', 'Flaky outer-crisp syrup-soaked heritage North Indian sweet', 10, true, false],
  ],

  // 20. Dry Fruits & Regional Sweets (22)
  'dryfruit-regional': [
    ['Kaju Katli (Pure Cashew)', 'Diamond-cut silky cashew fudge crowned with pure silver vark', 25, true, true],
    ['Kaju Pista Roll', 'Emerald pistachio core wrapped smoothly in fine cashew sheet', 30, true, true],
    ['Anjeer Dry Fruit Barfi', 'Naturally sweetened fig, almond, cashew & walnut healthy slice', 30, true, true],
    ['Kaju Anjeer Kalash', 'Jewel-like cashew cup brimming with honeyed roasted nuts', 35, true, true],
    ['Badam Pista Barfi', 'Premium almond-pistachio rich fudge with delicate cardamom', 30, true, false],
    ['Roasted Dry Fruit Laddu', 'Energy-rich dates, figs, almonds, cashews & edible gum balls', 25, true, true],
    ['Motichoor Laddu (Desi Ghee)', 'Tiny saffron boondi pearls bound soft in pure cow ghee', 0, true, true],
    ['Besan Laddu (Danedar)', 'Aromatic slow-roasted gram flour balls with pure ghee & melon seed', 0, true, true],
    ['Punjabi Pinni (Ghee)', 'Rich winter wheat-khoya-dryfruit balls warmed with ginger', 20, true, false],
    ['Til Gud Laddu / Gajak', 'Traditional toasted sesame & organic jaggery crisp bites', 10, true, false],
    ['Kesar Gujiya (Mawa)', 'Crisp crescent pastries stuffed with khoya, coconut & nuts', 15, true, true],
    ['Chandrakala (Stuffed)', 'Round syrup-glazed mawa & dry-fruit golden festive pastry', 15, true, false],
    ['Sohan Papdi (Flaky)', 'Melt-in-mouth layered spun sugar-gram flour delicate cubes', 0, true, false],
    ['Agra Petha (Dry & Kesar)', 'Translucent sweet ash-gourd bites in saffron & rose flavours', 10, true, false],
    ['Paan Petha Roll', 'Refreshing gulkand-filled petha wrapped in mint-green layer', 15, true, false],
    ['Gond Pak (Rajasthani)', 'Nutritious warming edible-gum, ghee & dry-fruit royal square', 25, true, false],
    ['Khaja (Silao Layered)', 'Crisp airy multi-layered traditional Bihari syrup pastry', 10, true, false],
    ['Chhena Poda (Odia Baked)', 'Smoky caramelized baked cottage-cheese & cashew Odia cake', 25, true, true],
    ['Shahi Baklava Assortment', 'Honey-soaked crisp filo pastry filled with crushed pistachios', 45, true, true],
    ['Khajoor (Dates) Nut Roll', 'Sugar-free naturally sweet soft date & toasted nut pinwheels', 25, true, false],
    ['Chocolate Dry Fruit Bites', 'Assorted roasted almonds & cashews dipped in Belgian cocoa', 30, true, true],
    ['Mysore Nannari Dryfruit Barfi', 'Nutty cardamom-scented heritage regional sweet slice', 20, true, false],
  ],

  // 21. South & Festival Sweets (22)
  'south-festival-sweets': [
    ['Ghee Mysore Pak', 'Melt-in-mouth golden Karnataka gram-flour & pure ghee square', 15, true, true],
    ['Ada Pradhaman (Kerala)', 'Rich coconut milk & jaggery rice-flake festival payasam', 20, true, true],
    ['Pal Payasam (Tamil)', 'Slow-simmered pink creamy sweet rice milk temple dessert', 15, true, true],
    ['Semiya Payasam', 'Warm cardamom vermicelli milk pudding with ghee-fried raisins', 0, true, false],
    ['Moong Dal Payasam (Parippu)', 'Velvety jaggery-coconut yellow lentil auspicious sweet', 15, true, false],
    ['Rava Kesari (Pineapple)', 'Bright golden saffron semolina sweet infused with pineapple', 0, true, true],
    ['Bobbatlu / Obbattu (Holige)', 'Soft sweet dal-jaggery flatbread brushed richly with ghee', 15, true, true],
    ['Ukadiche Modak (Steamed)', 'Iconic pleated rice dumplings filled with coconut & jaggery', 20, true, true],
    ['Fried Mawa Modak', 'Golden crisp festive sweet dumplings with cardamom filling', 15, true, false],
    ['Boorelu (Andhra Sweet)', 'Crisp lentil-coated sweet chana-jaggery festival spheres', 15, true, false],
    ['Pootharekulu (Paper Sweet)', 'Wafer-thin rice starch sheets folded with ghee, jaggery & nuts', 30, true, true],
    ['Kozhukattai (Sweet)', 'Traditional steamed soft coconut-jaggery festive dumplings', 15, true, false],
    ['Unniyappam', 'Caramelized soft banana-jaggery-rice ghee bite fritters', 15, true, false],
    ['Ariselu / Adhirasam', 'Classic crisp festive rice flour & organic jaggery discs', 15, true, false],
    ['Rajasthani Teej Ghevar', 'Crisp festive disc laced with saffron sugar syrup & silver vark', 20, true, true],
    ['Holi Thandai Malpua', 'Saffron-fennel spiked lacy sweet pancake topped with pistachio', 20, true, false],
    ['Navratri Singhara Barfi', 'Fasting-friendly water-chestnut flour silky sweet fudge', 15, true, false],
    ['Janmashtami Dhaniya Panjiri', 'Traditional toasted coriander, ghee & dry-fruit offering', 10, true, false],
    ['Karwa Chauth Feni (Sweet)', 'Silky spun golden vermicelli steeped in hot saffron milk', 15, true, false],
    ['Thekua (Chhath Special)', 'Crispy whole-wheat, jaggery, fennel & coconut festive biscuit', 10, true, false],
    ['Anarsa (Sesame Rice)', 'Crispy golden sesame-crusted fermented sweet rice disc', 15, true, false],
    ['Kaju Modak', 'Royal diamond-grade cashew paste sculpted into festive modaks', 30, true, true],
  ],

  // 22. International Desserts, Ice Cream & Bakery (26)
  'international-desserts': [
    ['Artisanal Belgian Dark Gelato', 'Rich 70% dark cocoa velvety gelato churned fresh in-house', 20, true, true],
    ['Madagascar Vanilla Bean Gelato', 'Pure pod-infused silky cream gelato scooped live', 0, true, true],
    ['Kesar Pista Royal Kulfi', 'Dense hand-churned saffron-pistachio traditional malai kulfi', 15, true, true],
    ['Matka Kulfi (Falooda Live)', 'Earthen pot kulfi served with vermicelli, rose syrup & sabja', 25, true, true],
    ['Paan Gulkand Ice Cream', 'Signature Banarasi fresh paan & rose-petal artisanal scoop', 15, true, true],
    ['Tender Coconut Ice Cream', 'Fresh malai & coconut chunk tropical handcrafted scoop', 15, true, false],
    ['Roasted Almond Butterscotch', 'Creamy butterscotch ribboned with crunchy caramelized almonds', 10, true, false],
    ['Alphanso Mango Sorbet', '100% dairy-free silky pure summer mango fruit scoop', 15, true, false],
    ['Live Belgian Waffle Station', 'Warm crisp waffles drizzled with Nutella, cream & sprinkles', 25, true, true],
    ['Chocolate Fountain Tower', '3-tier flowing melted chocolate with strawberries & marshmallows', 35, true, true],
    ['Warm Walnut Brownie & Scoop', 'Fudgy eggless chocolate brownie topped with vanilla ice cream', 25, true, true],
    ['Classic Italian Tiramisu', 'Espresso-soaked sponge layered with silky mascarpone cream', 35, true, true],
    ['New York Blueberry Cheesecake', 'Velvety baked cream cheese slice glazed with berry compote', 35, true, true],
    ['Red Velvet Cream Pastry', 'Moist crimson sponge frosted with tangy smooth cream cheese', 20, true, true],
    ['Dutch Truffle Chocolate Pastry', 'Decadent multi-layer dark chocolate ganache bakery slice', 20, true, true],
    ['Black Forest Gateau Slice', 'Classic whipped cream, chocolate shavings & cherry sponge', 15, true, false],
    ['Butterscotch Crunch Pastry', 'Light vanilla sponge layered with golden praline crunch', 15, true, false],
    ['Caramel Custard Pudding', 'Silky smooth baked eggless custard glazed in amber caramel', 15, true, false],
    ['Mango Panna Cotta', 'Delicate chilled Italian cream cup crowned with mango coulis', 25, true, false],
    ['French Macaron Trio', 'Crisp almond-meringue dainty cookies filled with flavored ganache', 35, true, true],
    ['Assorted Gourmet Cupcakes', 'Vanilla, cocoa & berry frosted miniature party cupcakes', 15, true, false],
    ['Fresh Fruit Tartlets', 'Crisp buttery pastry shells filled with custard & glazed fruits', 20, true, false],
    ['Chocolate Mousse Shot Cups', 'Airy whipped dark chocolate decadence in mini dessert glasses', 20, true, true],
    ['Lotus Biscoff Cheesecake Cup', 'Spiced caramelized biscuit layered cheesecake in mini jar', 35, true, true],
    ['Mini Glazed Ring Donuts', 'Soft fluffy doughnuts dipped in chocolate & pastel icing', 15, true, false],
    ['Cotton Candy Live Cloud', 'Fluffy pink & blue spun sugar sticks for kids & guests', 15, true, true],
  ],
};

function buildMasterBhojanCatalog(): CateringFoodMenuItem[] {
  const result: CateringFoodMenuItem[] = [];
  for (const cat of BHOJAN_STANDARD_CATEGORIES) {
    const tuples = RAW_BHOJAN_DATA[cat.id] || [];
    tuples.forEach((tuple, idx) => {
      const [name, desc, extraPerGuest, isJainFriendly, isSignature, isVeg] = tuple;
      result.push({
        id: `bhj-${cat.id}-${String(idx + 1).padStart(2, '0')}`,
        category: cat.id,
        name,
        desc,
        extraPerGuest,
        isVeg: isVeg !== undefined ? isVeg : cat.defaultVeg,
        isJainFriendly,
        isSignature,
        active: true,
      });
    });
  }
  return result;
}

export const MASTER_BHOJAN_FOOD_MENU: CateringFoodMenuItem[] = buildMasterBhojanCatalog();

/**
 * Merges saved foodMenu with the 22-category 500+ master catalog seamlessly:
 * - Normalizes legacy 9-category IDs to the new 22 categories
 * - If saved list is empty or old small seed (< 100 items), upgrades non-destructively
 *   so Admin custom dishes are preserved while all 500+ wedding dishes appear instantly!
 */
export function resolveBhojanFoodMenu(
  saved?: CateringFoodMenuItem[]
): CateringFoodMenuItem[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return MASTER_BHOJAN_FOOD_MENU;
  }
  const normalizedSaved = saved.map((item) => ({
    ...item,
    category: normalizeLegacyFoodCategory(item.category),
    isVeg:
      item.isVeg !== undefined
        ? item.isVeg
        : item.category !== 'non-veg-starters' &&
          item.category !== 'north-non-veg-curries',
  }));
  // If user still has the legacy small default menu (< 120 items), merge in all 500+ master items
  if (normalizedSaved.length < 120) {
    const existingNames = new Set(normalizedSaved.map((x) => x.name.trim().toLowerCase()));
    const merged: CateringFoodMenuItem[] = [...normalizedSaved];
    for (const master of MASTER_BHOJAN_FOOD_MENU) {
      if (!existingNames.has(master.name.trim().toLowerCase())) {
        merged.push(master);
      }
    }
    return merged;
  }
  return normalizedSaved;
}

export function resolveBhojanCategories(
  custom?: CateringFoodCategoryMeta[]
): CateringFoodCategoryMeta[] {
  if (!Array.isArray(custom) || custom.length === 0) {
    return BHOJAN_STANDARD_CATEGORIES;
  }
  const stdIds = new Set(BHOJAN_STANDARD_CATEGORIES.map((c) => c.id));
  const validCustom = custom
    .filter((c) => c && c.id && c.label && !stdIds.has(c.id))
    .map((c, i) => ({
      ...c,
      order: c.order || BHOJAN_STANDARD_CATEGORIES.length + i + 1,
      isCustom: true,
    }));
  return [...BHOJAN_STANDARD_CATEGORIES, ...validCustom];
}
