import type {
  BlogPost,
  Category,
  EducationalVideo,
  Lawyer,
  LegalArticle,
  OfficeLocation,
  PracticeArea,
  Tag,
} from '@/types/content';
import { CATEGORIES, TAGS } from '@/data/taxonomies';
import { PRACTICE_AREAS } from '@/data/practiceAreas';
import { LAWYERS } from '@/data/lawyers';
import { LEGAL_ARTICLES } from '@/data/articles';
import { BLOG_POSTS } from '@/data/blogPosts';
import { EDUCATIONAL_VIDEOS } from '@/data/videos';
import { OFFICES } from '@/data/offices';
import { getPublishedItems } from './contentUtils';

export {
  extractArticleToc,
  filterContentItems,
  getPublishedItems,
  paginateItems,
  validateConsultationForm,
  type ConsultationFormInput,
  type ConsultationValidationResult,
  type ContentFilterCriteria,
  type FilterableContentItem,
  type PaginationResult,
  type TocItem,
} from './contentUtils';

export function getPublishedPracticeAreas(): readonly PracticeArea[] {
  return getPublishedItems(PRACTICE_AREAS);
}

export function getPublishedLawyers(): readonly Lawyer[] {
  return getPublishedItems(LAWYERS);
}

export function getPublishedArticles(): readonly LegalArticle[] {
  return getPublishedItems(LEGAL_ARTICLES);
}

export function getPublishedBlogPosts(): readonly BlogPost[] {
  return getPublishedItems(BLOG_POSTS);
}

export function getPublishedVideos(): readonly EducationalVideo[] {
  return getPublishedItems(EDUCATIONAL_VIDEOS);
}

export function getPublishedOffices(): readonly OfficeLocation[] {
  return getPublishedItems(OFFICES);
}

export function getCategoryById(id: string): Category | undefined {
  return CATEGORIES.find((cat) => cat.id === id);
}

export function getTagById(id: string): Tag | undefined {
  return TAGS.find((tag) => tag.id === id);
}

export function getLawyerById(id: string): Lawyer | undefined {
  return getPublishedLawyers().find((lawyer) => lawyer.id === id);
}

export function getPracticeAreaById(id: string): PracticeArea | undefined {
  return getPublishedPracticeAreas().find((area) => area.id === id);
}

export function getArticleById(id: string): LegalArticle | undefined {
  return getPublishedArticles().find((article) => article.id === id);
}

export function getVideoById(id: string): EducationalVideo | undefined {
  return getPublishedVideos().find((video) => video.id === id);
}

export function getArticlesByAuthor(lawyerId: string): readonly LegalArticle[] {
  return getPublishedArticles().filter((article) => article.authorId === lawyerId);
}

export function getBlogPostsByAuthor(lawyerId: string): readonly BlogPost[] {
  return getPublishedBlogPosts().filter((post) => post.authorId === lawyerId);
}

export function getVideosByPresenter(lawyerId: string): readonly EducationalVideo[] {
  return getPublishedVideos().filter((video) => video.presenterId === lawyerId);
}

export function getRelatedArticles(
  currentArticle: LegalArticle,
  limit = 3
): readonly LegalArticle[] {
  return getPublishedArticles()
    .filter((candidate) => candidate.id !== currentArticle.id)
    .sort((a, b) => {
      const aScore =
        (a.categoryId === currentArticle.categoryId ? 2 : 0) +
        a.tagIds.filter((t) => currentArticle.tagIds.includes(t)).length;
      const bScore =
        (b.categoryId === currentArticle.categoryId ? 2 : 0) +
        b.tagIds.filter((t) => currentArticle.tagIds.includes(t)).length;
      return bScore - aScore;
    })
    .slice(0, limit);
}

export function getRelatedBlogPosts(currentPost: BlogPost, limit = 3): readonly BlogPost[] {
  return getPublishedBlogPosts()
    .filter((candidate) => candidate.id !== currentPost.id)
    .sort((a, b) => {
      const aScore =
        (a.categoryId === currentPost.categoryId ? 2 : 0) +
        a.tagIds.filter((t) => currentPost.tagIds.includes(t)).length;
      const bScore =
        (b.categoryId === currentPost.categoryId ? 2 : 0) +
        b.tagIds.filter((t) => currentPost.tagIds.includes(t)).length;
      return bScore - aScore;
    })
    .slice(0, limit);
}

export function getRelatedVideos(
  currentVideo: EducationalVideo,
  limit = 3
): readonly EducationalVideo[] {
  return getPublishedVideos()
    .filter((candidate) => candidate.id !== currentVideo.id)
    .sort((a, b) => {
      const aScore = a.categoryId === currentVideo.categoryId ? 2 : 0;
      const bScore = b.categoryId === currentVideo.categoryId ? 2 : 0;
      return bScore - aScore;
    })
    .slice(0, limit);
}
