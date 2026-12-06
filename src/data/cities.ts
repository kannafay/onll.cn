import type { WeatherCity } from "@/types/startpage"

export interface CityRegionGroup {
  region: string
  cities: WeatherCity[]
}

export const CITY_REGIONS: CityRegionGroup[] = [
  {
    region: "直辖市",
    cities: [
      { name: "北京", admin1: "北京市", country: "中国", latitude: 39.9042, longitude: 116.4074 },
      { name: "上海", admin1: "上海市", country: "中国", latitude: 31.2304, longitude: 121.4737 },
      { name: "天津", admin1: "天津市", country: "中国", latitude: 39.0842, longitude: 117.201 },
      { name: "重庆", admin1: "重庆市", country: "中国", latitude: 29.563, longitude: 106.5516 },
    ],
  },
  {
    region: "广东",
    cities: [
      { name: "广州", admin1: "广东省", country: "中国", latitude: 23.1291, longitude: 113.2644 },
      { name: "深圳", admin1: "广东省", country: "中国", latitude: 22.5431, longitude: 114.0579 },
      { name: "珠海", admin1: "广东省", country: "中国", latitude: 22.271, longitude: 113.5767 },
      { name: "佛山", admin1: "广东省", country: "中国", latitude: 23.0215, longitude: 113.1214 },
      { name: "东莞", admin1: "广东省", country: "中国", latitude: 23.0207, longitude: 113.7518 },
      { name: "惠州", admin1: "广东省", country: "中国", latitude: 23.1118, longitude: 114.4162 },
      { name: "中山", admin1: "广东省", country: "中国", latitude: 22.5176, longitude: 113.3928 },
      { name: "汕头", admin1: "广东省", country: "中国", latitude: 23.3541, longitude: 116.6819 },
    ],
  },
  {
    region: "浙江",
    cities: [
      { name: "杭州", admin1: "浙江省", country: "中国", latitude: 30.2741, longitude: 120.1551 },
      { name: "宁波", admin1: "浙江省", country: "中国", latitude: 29.8683, longitude: 121.544 },
      { name: "温州", admin1: "浙江省", country: "中国", latitude: 27.9938, longitude: 120.6994 },
      { name: "嘉兴", admin1: "浙江省", country: "中国", latitude: 30.7468, longitude: 120.7555 },
      { name: "绍兴", admin1: "浙江省", country: "中国", latitude: 30.0302, longitude: 120.5802 },
      { name: "金华", admin1: "浙江省", country: "中国", latitude: 29.0789, longitude: 119.6474 },
      { name: "台州", admin1: "浙江省", country: "中国", latitude: 28.6564, longitude: 121.4208 },
    ],
  },
  {
    region: "江苏",
    cities: [
      { name: "南京", admin1: "江苏省", country: "中国", latitude: 32.0603, longitude: 118.7969 },
      { name: "苏州", admin1: "江苏省", country: "中国", latitude: 31.2989, longitude: 120.5853 },
      { name: "无锡", admin1: "江苏省", country: "中国", latitude: 31.4912, longitude: 120.3119 },
      { name: "常州", admin1: "江苏省", country: "中国", latitude: 31.8112, longitude: 119.9741 },
      { name: "南通", admin1: "江苏省", country: "中国", latitude: 31.9802, longitude: 120.8943 },
      { name: "徐州", admin1: "江苏省", country: "中国", latitude: 34.2058, longitude: 117.2841 },
      { name: "扬州", admin1: "江苏省", country: "中国", latitude: 32.3942, longitude: 119.4129 },
    ],
  },
  {
    region: "四川",
    cities: [
      { name: "成都", admin1: "四川省", country: "中国", latitude: 30.5728, longitude: 104.0668 },
      { name: "绵阳", admin1: "四川省", country: "中国", latitude: 31.4675, longitude: 104.6791 },
      { name: "乐山", admin1: "四川省", country: "中国", latitude: 29.5521, longitude: 103.7656 },
      { name: "宜宾", admin1: "四川省", country: "中国", latitude: 28.7518, longitude: 104.6434 },
      { name: "泸州", admin1: "四川省", country: "中国", latitude: 28.8718, longitude: 105.4423 },
    ],
  },
  {
    region: "湖北",
    cities: [
      { name: "武汉", admin1: "湖北省", country: "中国", latitude: 30.5928, longitude: 114.3055 },
      { name: "宜昌", admin1: "湖北省", country: "中国", latitude: 30.6919, longitude: 111.2865 },
      { name: "襄阳", admin1: "湖北省", country: "中国", latitude: 32.009, longitude: 112.1224 },
      { name: "荆州", admin1: "湖北省", country: "中国", latitude: 30.3351, longitude: 112.2397 },
    ],
  },
  {
    region: "湖南",
    cities: [
      { name: "长沙", admin1: "湖南省", country: "中国", latitude: 28.2282, longitude: 112.9388 },
      { name: "株洲", admin1: "湖南省", country: "中国", latitude: 27.8274, longitude: 113.1338 },
      { name: "湘潭", admin1: "湖南省", country: "中国", latitude: 27.8297, longitude: 112.944 },
      { name: "衡阳", admin1: "湖南省", country: "中国", latitude: 26.8938, longitude: 112.5719 },
      { name: "岳阳", admin1: "湖南省", country: "中国", latitude: 29.3571, longitude: 113.1289 },
    ],
  },
  {
    region: "福建",
    cities: [
      { name: "福州", admin1: "福建省", country: "中国", latitude: 26.0745, longitude: 119.2965 },
      { name: "厦门", admin1: "福建省", country: "中国", latitude: 24.4798, longitude: 118.0894 },
      { name: "泉州", admin1: "福建省", country: "中国", latitude: 24.8741, longitude: 118.6757 },
      { name: "漳州", admin1: "福建省", country: "中国", latitude: 24.513, longitude: 117.6471 },
    ],
  },
  {
    region: "山东",
    cities: [
      { name: "济南", admin1: "山东省", country: "中国", latitude: 36.6512, longitude: 117.1201 },
      { name: "青岛", admin1: "山东省", country: "中国", latitude: 36.0671, longitude: 120.3826 },
      { name: "烟台", admin1: "山东省", country: "中国", latitude: 37.4638, longitude: 121.4479 },
      { name: "潍坊", admin1: "山东省", country: "中国", latitude: 36.7067, longitude: 119.1618 },
      { name: "威海", admin1: "山东省", country: "中国", latitude: 37.5131, longitude: 122.1204 },
    ],
  },
  {
    region: "河南",
    cities: [
      { name: "郑州", admin1: "河南省", country: "中国", latitude: 34.7466, longitude: 113.6253 },
      { name: "洛阳", admin1: "河南省", country: "中国", latitude: 34.6197, longitude: 112.454 },
      { name: "开封", admin1: "河南省", country: "中国", latitude: 34.7971, longitude: 114.3076 },
      { name: "南阳", admin1: "河南省", country: "中国", latitude: 32.9907, longitude: 112.5283 },
    ],
  },
  {
    region: "河北",
    cities: [
      { name: "石家庄", admin1: "河北省", country: "中国", latitude: 38.0428, longitude: 114.5149 },
      { name: "唐山", admin1: "河北省", country: "中国", latitude: 39.6309, longitude: 118.1802 },
      { name: "保定", admin1: "河北省", country: "中国", latitude: 38.874, longitude: 115.4646 },
      { name: "秦皇岛", admin1: "河北省", country: "中国", latitude: 39.9354, longitude: 119.5996 },
    ],
  },
  {
    region: "陕西",
    cities: [
      { name: "西安", admin1: "陕西省", country: "中国", latitude: 34.3416, longitude: 108.9398 },
      { name: "咸阳", admin1: "陕西省", country: "中国", latitude: 34.3296, longitude: 108.709 },
      { name: "宝鸡", admin1: "陕西省", country: "中国", latitude: 34.3619, longitude: 107.2375 },
    ],
  },
  {
    region: "安徽",
    cities: [
      { name: "合肥", admin1: "安徽省", country: "中国", latitude: 31.8206, longitude: 117.2272 },
      { name: "芜湖", admin1: "安徽省", country: "中国", latitude: 31.3529, longitude: 118.4329 },
      { name: "蚌埠", admin1: "安徽省", country: "中国", latitude: 32.9163, longitude: 117.3897 },
      { name: "黄山", admin1: "安徽省", country: "中国", latitude: 29.7147, longitude: 118.3375 },
    ],
  },
  {
    region: "江西",
    cities: [
      { name: "南昌", admin1: "江西省", country: "中国", latitude: 28.6829, longitude: 115.8582 },
      { name: "赣州", admin1: "江西省", country: "中国", latitude: 25.8318, longitude: 114.935 },
      { name: "九江", admin1: "江西省", country: "中国", latitude: 29.7051, longitude: 116.0019 },
    ],
  },
  {
    region: "东北",
    cities: [
      { name: "沈阳", admin1: "辽宁省", country: "中国", latitude: 41.8057, longitude: 123.4315 },
      { name: "大连", admin1: "辽宁省", country: "中国", latitude: 38.914, longitude: 121.6147 },
      { name: "长春", admin1: "吉林省", country: "中国", latitude: 43.8171, longitude: 125.3235 },
      { name: "哈尔滨", admin1: "黑龙江省", country: "中国", latitude: 45.8038, longitude: 126.535 },
    ],
  },
  {
    region: "西南",
    cities: [
      { name: "昆明", admin1: "云南省", country: "中国", latitude: 25.0389, longitude: 102.7183 },
      { name: "大理", admin1: "云南省", country: "中国", latitude: 25.6065, longitude: 100.2676 },
      { name: "丽江", admin1: "云南省", country: "中国", latitude: 26.855, longitude: 100.2278 },
      { name: "贵阳", admin1: "贵州省", country: "中国", latitude: 26.647, longitude: 106.6302 },
      { name: "拉萨", admin1: "西藏", country: "中国", latitude: 29.65, longitude: 91.1 },
    ],
  },
  {
    region: "华南",
    cities: [
      { name: "南宁", admin1: "广西", country: "中国", latitude: 22.817, longitude: 108.3665 },
      { name: "桂林", admin1: "广西", country: "中国", latitude: 25.2736, longitude: 110.29 },
      { name: "海口", admin1: "海南省", country: "中国", latitude: 20.044, longitude: 110.1999 },
      { name: "三亚", admin1: "海南省", country: "中国", latitude: 18.2528, longitude: 109.512 },
    ],
  },
  {
    region: "华北与西北",
    cities: [
      { name: "太原", admin1: "山西省", country: "中国", latitude: 37.8706, longitude: 112.5489 },
      { name: "呼和浩特", admin1: "内蒙古", country: "中国", latitude: 40.8424, longitude: 111.7492 },
      { name: "兰州", admin1: "甘肃省", country: "中国", latitude: 36.0611, longitude: 103.8343 },
      { name: "银川", admin1: "宁夏", country: "中国", latitude: 38.4872, longitude: 106.2309 },
      { name: "西宁", admin1: "青海省", country: "中国", latitude: 36.6171, longitude: 101.7782 },
      { name: "乌鲁木齐", admin1: "新疆", country: "中国", latitude: 43.8256, longitude: 87.6168 },
    ],
  },
  {
    region: "港澳台",
    cities: [
      { name: "香港", admin1: "中国香港", country: "中国", latitude: 22.3193, longitude: 114.1694 },
      { name: "澳门", admin1: "中国澳门", country: "中国", latitude: 22.1987, longitude: 113.5439 },
      { name: "台北", admin1: "中国台湾", country: "中国", latitude: 25.033, longitude: 121.5654 },
      { name: "高雄", admin1: "中国台湾", country: "中国", latitude: 22.6273, longitude: 120.3014 },
    ],
  },
  {
    region: "海外热门",
    cities: [
      { name: "东京", admin1: "日本", country: "日本", latitude: 35.6762, longitude: 139.6503 },
      { name: "大阪", admin1: "日本", country: "日本", latitude: 34.6937, longitude: 135.5023 },
      { name: "首尔", admin1: "韩国", country: "韩国", latitude: 37.5665, longitude: 126.978 },
      { name: "新加坡", admin1: "新加坡", country: "新加坡", latitude: 1.3521, longitude: 103.8198 },
      { name: "悉尼", admin1: "澳大利亚", country: "澳大利亚", latitude: -33.8688, longitude: 151.2093 },
      { name: "伦敦", admin1: "英国", country: "英国", latitude: 51.5072, longitude: -0.1276 },
      { name: "纽约", admin1: "美国", country: "美国", latitude: 40.7128, longitude: -74.006 },
      { name: "旧金山", admin1: "美国", country: "美国", latitude: 37.7749, longitude: -122.4194 },
    ],
  },
]

export const ALL_CITIES: WeatherCity[] = CITY_REGIONS.flatMap(
  (group) => group.cities
)

export const HOT_CITY_NAMES = [
  "北京",
  "上海",
  "广州",
  "深圳",
  "杭州",
  "成都",
  "武汉",
  "南京",
  "西安",
  "重庆",
  "苏州",
  "厦门",
]

export const HOT_CITIES: WeatherCity[] = HOT_CITY_NAMES.map((name) =>
  ALL_CITIES.find((c) => c.name === name)
).filter((c): c is WeatherCity => Boolean(c))

export function findRegionForCity(cityName: string): string {
  const found = CITY_REGIONS.find((group) =>
    group.cities.some((c) => c.name === cityName)
  )
  return found?.region ?? CITY_REGIONS[0].region
}

export function findNearestCity(
  latitude: number,
  longitude: number
): WeatherCity {
  let nearest = ALL_CITIES[0]
  let bestDist = Infinity

  for (const candidate of ALL_CITIES) {
    const dLat = candidate.latitude - latitude
    const dLon = candidate.longitude - longitude
    const dist = dLat * dLat + dLon * dLon
    if (dist < bestDist) {
      bestDist = dist
      nearest = candidate
    }
  }

  return bestDist < 2.25
    ? nearest
    : {
        name: "当前位置",
        latitude: Number(latitude.toFixed(4)),
        longitude: Number(longitude.toFixed(4)),
      }
}
