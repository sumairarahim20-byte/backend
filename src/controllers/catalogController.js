import { Category } from '../models/Category.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Service } from '../models/Service.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { escapeRegex, isValidObjectId } from '../utils/sanitize.js';

export const listCategories = asyncHandler(async (req, res) => {
  const filter = req.query.includeInactive === 'true' ? {} : { isActive: true };
  const categories = await Category.find(filter).sort({ sortOrder: 1, name: 1 });
  res.json({ success: true, categories });
});

export const createCategory = asyncHandler(async (req, res) => {
  const { name, nameUr, slug, description, descriptionUr, pillar, iconName, imageUrl } = req.body;
  if (!name || !slug) {
    throw new AppError('Category name and slug are required.', 400, 'VALIDATION_ERROR');
  }
  const category = await Category.create({
    name,
    nameUr: nameUr || '',
    slug: String(slug).toLowerCase(),
    description: description || '',
    descriptionUr: descriptionUr || '',
    pillar: pillar || 'Home',
    iconName: iconName || 'Wrench',
    imageUrl: imageUrl || '',
  });
  res.status(201).json({ success: true, category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    throw new AppError('Invalid category ID.', 400, 'INVALID_ID');
  }
  const category = await Category.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!category) throw new AppError('Category not found.', 404, 'NOT_FOUND');
  res.json({ success: true, category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    throw new AppError('Invalid category ID.', 400, 'INVALID_ID');
  }
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) throw new AppError('Category not found.', 404, 'NOT_FOUND');
  res.json({ success: true, message: 'Category deleted.' });
});

export const listServices = asyncHandler(async (req, res) => {
  const { q, category, area, city, pillar, featured, page = 1, limit = 24 } = req.query;
  const query = { isActive: true };

  if (q) {
    const safeRx = new RegExp(escapeRegex(String(q).trim()), 'i');
    query.$or = [{ title: safeRx }, { titleUr: safeRx }, { description: safeRx }];
  }

  if (category) {
    if (isValidObjectId(String(category))) {
      query.category = category;
    } else {
      const catDoc = await Category.findOne({ slug: String(category).toLowerCase() });
      if (catDoc) query.category = catDoc._id;
      else return res.json({ success: true, services: [], pagination: { total: 0, page: 1, pages: 1 } });
    }
  }

  if (pillar) {
    const catDocs = await Category.find({ pillar: String(pillar) }).select('_id');
    query.category = { $in: catDocs.map((c) => c._id) };
  }

  if (area || city) {
    const loc = escapeRegex(String(area || city).trim());
    query.areas = new RegExp(loc, 'i');
  }

  if (featured === 'true') {
    query.featured = true;
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 24));
  const skip = (pageNum - 1) * limitNum;

  const [services, total] = await Promise.all([
    Service.find(query)
      .populate('category', 'name nameUr slug pillar iconName')
      .sort({ featured: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Service.countDocuments(query),
  ]);

  res.json({
    success: true,
    services,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
});

export const getServiceDetail = asyncHandler(async (req, res) => {
  const { idOrSlug } = req.params;
  const query = isValidObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() };

  const service = await Service.findOne(query).populate('category');
  if (!service) {
    throw new AppError('Service not found.', 404, 'SERVICE_NOT_FOUND');
  }

  // Return verified providers offering this service or its category
  const providers = await ProviderProfile.find({
    verificationStatus: 'Approved',
    isAcceptingJobs: true,
    $or: [{ services: service._id }, { categories: service.category._id }],
  })
    .populate('user', 'name city area avatarUrl')
    .select('user businessName bio experienceYears city operatingAreas averageRating reviewCount completedJobsCount verificationStatus')
    .sort({ averageRating: -1, completedJobsCount: -1 });

  res.json({
    success: true,
    service,
    verifiedProviders: providers,
  });
});

export const createService = asyncHandler(async (req, res) => {
  const { category, title, titleUr, slug, description, descriptionUr, basePrice, durationMinutes, areas, imageUrl, featured } = req.body;
  if (!category || !title || !slug || !description || !basePrice) {
    throw new AppError('Missing required service fields.', 400, 'VALIDATION_ERROR');
  }
  const service = await Service.create({
    category,
    title,
    titleUr: titleUr || '',
    slug: String(slug).toLowerCase(),
    description,
    descriptionUr: descriptionUr || '',
    basePrice: Number(basePrice),
    durationMinutes: Number(durationMinutes) || 60,
    areas: Array.isArray(areas) ? areas : ['Karachi', 'Lahore', 'Islamabad'],
    imageUrl: imageUrl || '',
    featured: Boolean(featured),
  });
  res.status(201).json({ success: true, service });
});

export const updateService = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    throw new AppError('Invalid service ID.', 400, 'INVALID_ID');
  }
  const service = await Service.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!service) throw new AppError('Service not found.', 404, 'NOT_FOUND');
  res.json({ success: true, service });
});

export const deleteService = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    throw new AppError('Invalid service ID.', 400, 'INVALID_ID');
  }
  const service = await Service.findByIdAndDelete(req.params.id);
  if (!service) throw new AppError('Service not found.', 404, 'NOT_FOUND');
  res.json({ success: true, message: 'Service deleted.' });
});
